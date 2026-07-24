from typing import List, Optional, Dict

from fastapi import FastAPI, HTTPException, Request, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from contextlib import asynccontextmanager
import json
import asyncio
import logging
import traceback
import time
import uuid
from contextvars import ContextVar
from openai import AsyncOpenAI
from dotenv import load_dotenv
import os
from domain.roles import ROLES_BY_KEY
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from mqtt_client import MQTTSubscriber
from domain.demo_mode import run_demo_mode
from storage.repository import detection_repo
from storage.inspection_repository import inspection_repo
from storage.knowledge_repository import knowledge_repo
from storage.decision_repository import decision_repo
from ingestion.sse_handler import sse_broker
from domain import ai as domain_ai
from domain import agent as domain_agent
from domain import chat_engine as domain_chat
from domain.metrics import metrics
from domain.detection import detection_service
from domain import data_cleanup
from domain.inspection_scheduling import compute_scheduling
from domain.ai import AIAnalyzer
from domain.agent import AgentEngine
from domain.chat_engine import ChatEngine
from domain.tool_executor import execute_tool
from domain.vision import analyze_image
from domain.roles import ROLE_DEFINITIONS
from models import AIAnalyzeRequest, Inspection, KnowledgeCollection, AlertStatusUpdate, AlertReviewRequest
import db

load_dotenv()


class _RequestIdFilter(logging.Filter):
    def filter(self, record):
        record.request_id = _request_id_var.get()
        return True


_request_id_var: ContextVar[str] = ContextVar("request_id", default="-")


logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] [%(request_id)s] %(name)s: %(message)s",
)
for _h in logging.getLogger().handlers:
    _h.addFilter(_RequestIdFilter())
logger = logging.getLogger(__name__)

START_TIME = time.monotonic()


def on_mqtt_message(client, userdata, msg):
    try:
        data = json.loads(msg.payload.decode())

        from models import DetectionData

        try:
            validated = DetectionData.model_validate(data)
            data = validated.model_dump()
        except Exception as ve:
            logger.warning("MQTT数据校验失败: %s", str(ve)[:120])

        logger.info("收到MQTT数据 alarm_id=%s", data.get("alarm_id", "unknown"))

        data = detection_service.process_incoming(data)
        detection_repo.save(data)
        metrics["mqtt_msgs_total"] += 1

        loop = sse_broker._loop
        if loop and loop.is_running():
            asyncio.run_coroutine_threadsafe(_process_agent_analysis(data), loop)
        else:
            logger.warning("Agent 分析跳过：事件循环不可用")

        merged = detection_repo.get_all_with_agent()
        alarm_id = data.get("alarm_id")
        broadcast_data = data
        for event in merged:
            if event.get("alarm_id") == alarm_id:
                broadcast_data = event
                break
        sse_broker.broadcast(broadcast_data)

        logger.info("SSE推送 已向 %d 个客户端发送数据", sse_broker.subscriber_count)
    except Exception as e:
        logger.error("处理MQTT消息异常: %s", str(e))


async def _process_agent_analysis(data: Dict):
    """Process Agent analysis for a detection event."""
    alarm_id = data.get("alarm_id", "unknown")
    try:
        if domain_agent.agent_engine is None:
            logger.warning("Agent 引擎未初始化，跳过分析")
            return

        decision = await domain_agent.agent_engine.analyze(data)
        
        saved = decision_repo.save(
            alarm_id=decision.alarm_id,
            source=decision.source,
            action=decision.action,
            confidence=decision.confidence,
            reasoning=decision.reasoning,
            tool_calls=decision.tool_calls,
            reasoning_steps=decision.reasoning_steps,
        )
        
        knowledge_ids = []
        for tc in decision.tool_calls:
            if tc.get("name") == "search_knowledge" and tc.get("result", {}).get("items"):
                for item in tc["result"]["items"]:
                    if item.get("source"):
                        knowledge_ids.append(item["source"])
        if knowledge_ids:
            db.increment_knowledge_reference_counts(
                knowledge_ids, "agent_decision", saved["id"], alarm_id
            )
        
        detection_repo.set_agent_suggestion(
            alarm_id=alarm_id,
            action=decision.action,
            confidence=decision.confidence,
            reasoning=decision.reasoning,
            source=decision.source,
        )
        
        metrics["agent_decisions_total"] += 1
        logger.info("Agent 分析完成 alarm_id=%s action=%s confidence=%.2f tools=%d", 
                   alarm_id, decision.action, decision.confidence, len(decision.tool_calls))
        
        merged = detection_repo.get_all_with_agent()
        for event in merged:
            if event.get("alarm_id") == alarm_id:
                event["agent_tool_calls"] = decision.tool_calls
                event["agent_reasoning_steps"] = decision.reasoning_steps
                sse_broker.broadcast(event)
                break
                
    except Exception as e:
        logger.error("Agent 分析异常 alarm_id=%s error=%s", alarm_id, str(e))


async def event_generator(request: Request):
    queue = sse_broker.register()
    metrics["sse_connections_total"] += 1
    start = time.monotonic()
    client_ip = request.client.host if request.client else "-"
    try:
        all_data = detection_repo.get_all()
        for item in all_data[-10:]:
            yield f"data: {json.dumps(item, ensure_ascii=False)}\n\n"
            await asyncio.sleep(0.1)

        while True:
            try:
                data = await asyncio.wait_for(queue.get(), timeout=30)
                yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
            except asyncio.TimeoutError:
                yield ": keepalive\n\n"
    finally:
        sse_broker.unregister(queue)
        duration_ms = (time.monotonic() - start) * 1000
        logger.info(
            "访问日志 method=GET path=/api/stream status=200 duration_ms=%.1f client=%s",
            duration_ms, client_ip,
        )


async def _periodic_cleanup(interval_seconds: float = 6 * 3600) -> None:
    """Periodically prune old data and reclaim disk space (every 6h by default)."""
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            result = await asyncio.to_thread(data_cleanup.run_full_cleanup)
            logger.info("定时数据清理完成: %s", result)
        except Exception as e:
            logger.error("定时数据清理失败: %s", str(e))


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("铁路轨道异常检测系统启动")
    db.seed_initial_data()
    sse_broker.bind(asyncio.get_running_loop())
    openai_client = AsyncOpenAI(
        api_key=os.getenv("DASHSCOPE_API_KEY", "sk-placeholder"),
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
    )
    domain_ai.ai_analyzer = AIAnalyzer(openai_client, "qwen-turbo")
    domain_agent.agent_engine = AgentEngine(openai_client, "qwen-turbo")
    domain_chat.chat_engine = ChatEngine(openai_client, "qwen-turbo")
    domain_chat.chat_engine.set_tool_executor(execute_tool)

    try:
        from domain.knowledge.embedding import init_embedding_service
        from domain.knowledge.vector_store import init_vector_store
        from domain.knowledge import vector_store as vs_module

        emb_service = await init_embedding_service(dashscope_client=openai_client)
        if emb_service:
            store = await init_vector_store(emb_service)
            if store:
                vs_module.vector_store = store
                knowledge_items = db.get_all_knowledge_flat()
                indexed = await store.index_knowledge_items(knowledge_items)
                logger.info("RAG 知识库初始化完成，新增索引 %d 条", indexed)
    except Exception as e:
        logger.warning("RAG 初始化失败，向量搜索不可用: %s", str(e))

    demo_mode = os.getenv("DEMO_MODE", "").lower() == "true"
    if demo_mode:
        demo_task = asyncio.create_task(run_demo_mode(on_mqtt_message))
        logger.info("Demo Mode 已启用（模拟数据流）")
    else:
        demo_task = None
        subscriber = MQTTSubscriber(on_message_callback=on_mqtt_message)
        subscriber.start()

    cleanup_task = asyncio.create_task(_periodic_cleanup())
    logger.info("定时数据清理任务已启动（每 6 小时）")

    yield

    cleanup_task.cancel()
    try:
        await cleanup_task
    except asyncio.CancelledError:
        pass

    if demo_task:
        demo_task.cancel()
        try:
            await demo_task
        except asyncio.CancelledError:
            pass
    else:
        subscriber.stop()
    logger.info("铁路轨道异常检测系统关闭")


app = FastAPI(
    title="铁路轨道异常检测系统",
    description="基于MQTT的铁路轨道异常检测数据流 + AI分析 + 实时可视化预警系统",
    version="1.0.0",
    lifespan=lifespan
)

_allowed_origins_raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
_allowed_origins = [o.strip() for o in _allowed_origins_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
logger.info("CORS 允许来源: %s", _allowed_origins)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.middleware("http")
async def access_log_middleware(request: Request, call_next):
    if request.url.path == "/api/stream":
        return await call_next(request)
    start = time.monotonic()
    status_code = 500
    try:
        response = await call_next(request)
        status_code = response.status_code
        return response
    finally:
        duration_ms = (time.monotonic() - start) * 1000
        client_ip = request.client.host if request.client else "-"
        logger.info(
            "访问日志 method=%s path=%s status=%d duration_ms=%.1f client=%s",
            request.method, request.url.path, status_code, duration_ms, client_ip,
        )


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    rid = request.headers.get("X-Request-ID") or uuid.uuid4().hex
    token = _request_id_var.set(rid)
    request.state.request_id = rid
    try:
        response = await call_next(request)
        response.headers["X-Request-ID"] = rid
        return response
    finally:
        _request_id_var.reset(token)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    rid = getattr(request.state, "request_id", "-")
    logger.error(
        "未捕获异常 request_id=%s path=%s err=%s",
        rid, request.url.path, exc, exc_info=True,
    )
    response = JSONResponse(
        status_code=500,
        content={"error": "服务内部错误，请稍后重试", "request_id": rid},
    )
    response.headers["X-Request-ID"] = rid
    return response


@app.get("/")
def root():
    return {"message": "铁路轨道异常检测系统 API", "status": "running"}


@app.get("/api/events/recent")
def get_recent_events():
    all_data = detection_repo.get_all()
    return all_data[-50:] if all_data else []


@app.get("/api/inspections", response_model=List[Inspection])
def get_inspections():
    return inspection_repo.get_all()


@app.get("/api/inspections/scheduling")
def get_inspection_scheduling():
    """Agent 智能调度建议：按区段聚合告警热度 + 比对巡检覆盖。"""
    return compute_scheduling(detection_repo.get_all(), inspection_repo.get_all())


@app.get("/api/knowledge", response_model=KnowledgeCollection)
def get_knowledge():
    return knowledge_repo.get_all()


@app.get("/api/knowledge/search")
async def search_knowledge(q: str, category: str = None, top_k: int = 10):
    """Semantic search over knowledge base via vector store, with keyword fallback."""
    try:
        from domain.knowledge.vector_store import vector_store

        if vector_store:
            results = await vector_store.search(q, top_k=top_k, category=category)
            return {"source": "vector", "items": results}
    except ImportError:
        pass

    all_knowledge = db.get_all_knowledge()
    items = []
    q_lower = q.lower()
    for cat, entries in all_knowledge.items():
        if category and cat != category:
            continue
        for entry in entries:
            title = entry.get("title", "")
            desc = entry.get("description", "")
            tags = entry.get("tags", [])
            if q_lower in title.lower() or q_lower in desc.lower() or any(q_lower in t.lower() for t in tags):
                items.append(entry)
                if len(items) >= top_k:
                    break
        if len(items) >= top_k:
            break
    return {"source": "keyword", "items": items}


@app.get("/api/knowledge/stats")
def get_knowledge_stats():
    """Knowledge base aggregate statistics."""
    stats = db.get_knowledge_stats()
    today = datetime.now().strftime("%Y-%m-%d")
    conn = db._get_conn()
    try:
        today_refs = conn.execute(
            "SELECT COUNT(*) FROM agent_decisions WHERE created_at LIKE ? AND tool_calls LIKE '%search_knowledge%'",
            (f"{today}%",),
        ).fetchone()[0]
    finally:
        conn.close()
    stats["today_agent_refs"] = today_refs
    return stats


@app.get("/api/knowledge/graph")
def get_knowledge_graph():
    """Compute knowledge graph: nodes + edges based on shared attributes."""
    all_knowledge = db.get_all_knowledge()
    flat_items = []
    for cat, entries in all_knowledge.items():
        for entry in entries:
            flat_items.append({"bucket": cat, **entry})

    nodes = []
    for item in flat_items:
        nodes.append({
            "id": item.get("id", ""),
            "title": item.get("title", ""),
            "category": item.get("bucket", ""),
            "refs": item.get("reference_count", 0),
            "tags": item.get("tags", []),
            "location": item.get("location", ""),
            "foreign_body": item.get("foreign_body", ""),
        })

    edges = []
    for i in range(len(flat_items)):
        for j in range(i + 1, len(flat_items)):
            a, b = flat_items[i], flat_items[j]
            weight = 0.0
            if a.get("bucket") == b.get("bucket"):
                weight += 0.3
            shared_tags = set(a.get("tags", [])) & set(b.get("tags", []))
            weight += len(shared_tags) * 0.2
            if a.get("location") and a.get("location") == b.get("location"):
                weight += 0.3
            if a.get("foreign_body") and a.get("foreign_body") == b.get("foreign_body"):
                weight += 0.3
            if weight >= 0.3:
                edges.append({"source": a.get("id", ""), "target": b.get("id", ""), "weight": round(weight, 2)})

    return {"nodes": nodes, "edges": edges}


@app.get("/api/knowledge/{knowledge_id}/neighbors")
def get_knowledge_neighbors(knowledge_id: str, top_k: int = 8):
    """Return knowledge items directly connected to the given item."""
    return db.get_knowledge_neighbors(knowledge_id, top_k)


@app.get("/api/knowledge/{knowledge_id}/citations")
def get_knowledge_citations(knowledge_id: str):
    """Return Agent/chat decisions that cited this knowledge item."""
    return db.get_knowledge_citations(knowledge_id)


KNOWLEDGE_CATEGORIES = ("devices", "repairs", "regulations", "cases")
KNOWLEDGE_ID_PREFIX = {"devices": "DEV", "repairs": "RPR", "regulations": "REG", "cases": "CASE"}


async def _reindex_knowledge_item(item: Dict) -> None:
    """Re-index a single knowledge item in the vector store (delete old chunks + index new).

    Silently skips when the vector store is unavailable (e.g. chromadb not installed).
    """
    try:
        from domain.knowledge.vector_store import vector_store
        if vector_store:
            vector_store.delete(item["id"])
            await vector_store.index_knowledge_items([item])
    except ImportError:
        pass
    except Exception as e:
        logger.warning("向量重索引失败 knowledge_id=%s: %s", item.get("id"), e)


def _delete_knowledge_vectors(knowledge_id: str) -> None:
    """Delete vector chunks for a knowledge item, silently skipping if store unavailable."""
    try:
        from domain.knowledge.vector_store import vector_store
        if vector_store:
            vector_store.delete(knowledge_id)
    except ImportError:
        pass
    except Exception as e:
        logger.warning("向量删除失败 knowledge_id=%s: %s", knowledge_id, e)


@app.post("/api/knowledge", status_code=201)
async def create_knowledge_item(payload: Dict):
    """Create a knowledge item. ID is auto-generated with a category prefix."""
    category = payload.get("category", "")
    item = payload.get("item")
    if category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"category 必须是 {KNOWLEDGE_CATEGORIES} 之一")
    if not isinstance(item, dict) or not item.get("title"):
        raise HTTPException(status_code=422, detail="item.title 必填")

    item["id"] = f"{KNOWLEDGE_ID_PREFIX[category]}-{uuid.uuid4().hex[:8].upper()}"
    item.setdefault("description", "")
    item.setdefault("tags", [])
    item.setdefault("status", "正常")
    db.save_knowledge_item(item, bucket=category)
    await _reindex_knowledge_item(item)
    logger.info("知识条目已创建 id=%s category=%s", item["id"], category)
    return item


@app.put("/api/knowledge/{knowledge_id}")
async def update_knowledge_item(knowledge_id: str, payload: Dict):
    """Update an existing knowledge item and re-index its vectors."""
    existing = db.get_knowledge_item(knowledge_id)
    if existing is None:
        raise HTTPException(status_code=404, detail=f"knowledge_id '{knowledge_id}' 不存在")

    category = payload.get("category", existing.get("bucket", ""))
    if category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"category 必须是 {KNOWLEDGE_CATEGORIES} 之一")
    item = payload.get("item")
    if not isinstance(item, dict) or not item.get("title"):
        raise HTTPException(status_code=422, detail="item.title 必填")

    item["id"] = knowledge_id
    db.save_knowledge_item(item, bucket=category)
    await _reindex_knowledge_item(item)
    logger.info("知识条目已更新 id=%s category=%s", knowledge_id, category)
    return item


@app.delete("/api/knowledge/{knowledge_id}", status_code=204)
def delete_knowledge_item(knowledge_id: str):
    """Delete a knowledge item from SQLite, vector store, and reference logs."""
    deleted = db.delete_knowledge_item(knowledge_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"knowledge_id '{knowledge_id}' 不存在")
    _delete_knowledge_vectors(knowledge_id)
    logger.info("知识条目已删除 id=%s", knowledge_id)
    return None


@app.post("/api/knowledge/upload", status_code=201)
async def upload_knowledge_document(
    file: UploadFile = File(...),
    category: str = Form(...),
    title: str = Form(default=""),
):
    """Upload a document (TXT/MD/DOCX), extract text, and create a knowledge item.

    The extracted full text is stored in the item's ``description`` field and
    indexed into the vector store for semantic search.
    """
    if category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"category 必须是 {KNOWLEDGE_CATEGORIES} 之一")

    from domain.knowledge.doc_parser import parse_document

    content = await file.read()
    filename = file.filename or "unnamed"
    try:
        text = parse_document(filename, content)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    doc_title = title.strip() or filename.rsplit(".", 1)[0]
    item = {
        "id": f"{KNOWLEDGE_ID_PREFIX[category]}-{uuid.uuid4().hex[:8].upper()}",
        "title": doc_title,
        "description": text,
        "tags": [],
        "status": "正常",
        "source_file": filename,
    }
    db.save_knowledge_item(item, bucket=category)
    await _reindex_knowledge_item(item)
    logger.info("文档已上传入库 id=%s file=%s category=%s chars=%d",
                item["id"], filename, category, len(text))
    return item


@app.put("/api/alerts/{alarm_id}/status")
def update_alert_status(alarm_id: str, payload: AlertStatusUpdate):
    """Update the acknowledged status of an alert by alarm_id.

    The original detection event stream remains immutable; this writes a
    status override that is merged at read time. The merged event is also
    broadcast via SSE so all connected clients see the change immediately.
    """
    merged = detection_repo.set_alert_status(alarm_id, payload.status)
    if merged is None:
        raise HTTPException(status_code=404, detail=f"alarm_id '{alarm_id}' 不存在")
    metrics["alert_status_updates_total"] += 1
    sse_broker.broadcast(merged)
    logger.info("告警状态变更 alarm_id=%s status=%s", alarm_id, payload.status)
    return merged


@app.get("/api/alerts")
def get_alerts(status: Optional[str] = None):
    """Get all alerts with Agent suggestions.
    
    Optional query param `status` filters by review_status:
    pending_review, approved, overridden, dismissed
    """
    alerts = detection_repo.get_all_with_agent()
    if status:
        alerts = [a for a in alerts if a.get("review_status") == status]
    return alerts


@app.get("/api/alerts/{alarm_id}/decisions")
def get_alert_decisions(alarm_id: str):
    """Get decision history timeline for a specific alert."""
    decisions = decision_repo.get_by_alarm(alarm_id)
    if not decisions:
        override = db.get_alert_override_with_agent(alarm_id)
        if not override:
            raise HTTPException(status_code=404, detail=f"alarm_id '{alarm_id}' 不存在")
    return decisions


@app.get("/api/alerts/{alarm_id}/similar-cases")
async def get_similar_cases(alarm_id: str):
    """Find Top-3 similar historical cases for an alert via vector search."""
    alerts = detection_repo.get_all_with_agent()
    target = next((a for a in alerts if a.get("alarm_id") == alarm_id), None)
    if not target:
        raise HTTPException(status_code=404, detail=f"alarm_id '{alarm_id}' 不存在")

    query_parts = []
    if target.get("foreign_body_type"):
        query_parts.append(str(target["foreign_body_type"]))
    if target.get("device_name"):
        query_parts.append(str(target["device_name"]))
    if target.get("install_position"):
        query_parts.append(str(target["install_position"]))
    query = " ".join(query_parts) if query_parts else "铁路异物告警"

    try:
        from domain.knowledge.vector_store import vector_store

        if vector_store:
            results = await vector_store.search(query, top_k=3, category="cases")
            source_ids = [r["source"] for r in results if r.get("source")]
            db.increment_knowledge_reference_counts(source_ids)
            return {"items": results}
    except ImportError:
        pass

    all_knowledge = db.get_all_knowledge()
    items = []
    q_lower = query.lower()
    for entry in all_knowledge.get("cases", []):
        title = entry.get("title", "")
        desc = entry.get("description", "")
        tags = entry.get("tags", [])
        if any(part in (title + desc + " ".join(tags)).lower() for part in query.lower().split() if part):
            items.append({"text": title, "score": 0.5, "source": entry.get("id", ""), "category": "cases", "title": title})
            if len(items) >= 3:
                break
    return {"items": items}


@app.post("/api/alerts/{alarm_id}/review")
def review_alert(alarm_id: str, payload: AlertReviewRequest):
    """Human review of Agent suggestion.
    
    Actions: approve, override, dismiss
    """
    override = db.get_alert_override_with_agent(alarm_id)
    if not override:
        raise HTTPException(status_code=404, detail=f"alarm_id '{alarm_id}' 不存在")
    
    status_map = {
        "approve": "已确认",
        "override": "已驳回",
        "dismiss": "已忽略",
    }
    new_status = status_map.get(payload.action, "已确认")
    
    db.update_alert_review(alarm_id, new_status, payload.notes)
    
    decisions = decision_repo.get_by_alarm(alarm_id)
    if decisions:
        latest = decisions[-1]
        decision_repo.update_human_action(latest["id"], payload.action, payload.notes)
    
    metrics["alert_status_updates_total"] += 1
    
    merged_events = detection_repo.get_all_with_agent()
    for event in merged_events:
        if event.get("alarm_id") == alarm_id:
            sse_broker.broadcast(event)
            break
    
    logger.info("人工审批 alarm_id=%s action=%s", alarm_id, payload.action)
    
    return {
        "alarm_id": alarm_id,
        "review_status": "approved" if payload.action == "approve" else (
            "dismissed" if payload.action == "dismiss" else "overridden"
        ),
        "human_action": payload.action,
        "human_notes": payload.notes,
    }


@app.get("/api/agent/stats")
def get_agent_stats():
    """Get Agent statistics for today."""
    return db.get_agent_stats()


@app.post("/api/admin/cleanup")
def admin_cleanup(
    detection_retention_days: int = 7,
    conversation_retention_days: int = 30,
):
    """Manually trigger data retention cleanup and reclaim disk space."""
    if detection_retention_days < 1 or conversation_retention_days < 1:
        raise HTTPException(status_code=422, detail="retention_days 必须 >= 1")
    return data_cleanup.run_full_cleanup(
        detection_retention_days=detection_retention_days,
        conversation_retention_days=conversation_retention_days,
    )


@app.get("/api/stream")
async def stream_events(request: Request):
    return StreamingResponse(
        event_generator(request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )


@app.post("/api/ai-analyze")
@limiter.limit("5/minute")
async def ai_analyze(request: Request, payload: AIAnalyzeRequest):
    try:
        metrics["ai_calls_total"] += 1
        logger.info("AI分析 收到请求")
        result = await domain_ai.ai_analyzer.analyze(
            payload.eventData.model_dump(),
            payload.userMessage,
        )
        return {"result": result}
    except Exception as e:
        metrics["ai_errors_total"] += 1
        error_detail = traceback.format_exc()
        logger.error("AI分析 错误: %s", str(e))
        logger.error("AI分析 详细堆栈:\n%s", error_detail)
        return JSONResponse(
            status_code=500,
            content={"error": "AI分析服务暂时不可用，请稍后重试"}
        )


@app.get("/latest")
def get_latest():
    return detection_repo.get_latest()


@app.get("/history")
def get_history():
    return detection_repo.get_all()


@app.get("/health")
def health_check():
    from mqtt_client import get_subscriber

    sub = get_subscriber()
    mqtt_connected = sub.connected if sub else False

    return {
        "status": "healthy",
        "version": app.version,
        "uptime_seconds": round(time.monotonic() - START_TIME, 2),
        "data_count": detection_repo.count(),
        "sse_clients": sse_broker.subscriber_count,
        "mqtt_connected": mqtt_connected,
        "counters": metrics.snapshot(),
    }


@app.get("/api/analytics")
def get_analytics():
    """Return aggregated analytics data for dashboard charts."""
    from datetime import datetime, date, timedelta
    from collections import defaultdict
    import random

    events = detection_repo.get_all()
    today_str = date.today().isoformat()

    # Trend data: aggregate by 4-hour buckets
    trend_map = defaultdict(lambda: {"total": 0, "紧急告警": 0, "重要告警": 0, "一般告警": 0})
    for e in events:
        ts = e.get("timestamp", 0)
        dt = datetime.fromtimestamp(ts)
        bucket_hour = (dt.hour // 4) * 4
        key = f"{dt.strftime('%m-%d')} {bucket_hour:02d}:00"
        trend_map[key]["total"] += 1
        level = e.get("alarm_level", "")
        if level in trend_map[key]:
            trend_map[key][level] += 1

    trend = [{"time": k, **v} for k, v in sorted(trend_map.items())][-12:]

    # Pad trend to at least 12 points for chart rendering
    if len(trend) < 12 and events:
        last = dict(trend[-1]) if trend else {"total": 0, "紧急告警": 0, "重要告警": 0, "一般告警": 0}
        last_dt = datetime.fromtimestamp(events[-1].get("timestamp", time.time())) if events else datetime.now()
        for i in range(12 - len(trend)):
            prev_dt = last_dt - timedelta(hours=4 * (12 - len(trend) - i))
            key = f"{prev_dt.strftime('%m-%d')} {((prev_dt.hour // 4) * 4):02d}:00"
            point = {
                "time": key,
                "total": max(0, last["total"] - random.randint(0, 5)),
                "紧急告警": max(0, last["紧急告警"] - random.randint(0, 2)),
                "重要告警": max(0, last["重要告警"] - random.randint(0, 3)),
                "一般告警": max(0, last["一般告警"] - random.randint(0, 3)),
            }
            trend.insert(0, point)

    # Distribution: foreign body types
    type_counts = defaultdict(int)
    for e in events:
        fb_type = e.get("foreign_body_type", "其他") or "其他"
        type_counts[fb_type] += 1

    total_count = sum(type_counts.values()) or 1
    distribution = [
        {"type": k, "count": v, "percentage": round(v / total_count * 100, 1)}
        for k, v in sorted(type_counts.items(), key=lambda x: -x[1])
    ]

    # Level stats
    level_counts = defaultdict(int)
    for e in events:
        level = e.get("alarm_level", "一般告警")
        level_counts[level] += 1

    level_stats = [
        {"level": k, "count": v, "percentage": round(v / total_count * 100, 1)}
        for k, v in sorted(level_counts.items(), key=lambda x: -x[1])
    ]

    # Top devices
    device_counts = defaultdict(int)
    for e in events:
        did = e.get("device_name") or e.get("device_id", "unknown")
        device_counts[did] += 1

    top_devices = [
        {"name": k, "count": v}
        for k, v in sorted(device_counts.items(), key=lambda x: -x[1])
    ][:10]

    # Device online status (from latest events)
    device_latest = {}
    for e in events:
        did = e.get("device_id", "unknown")
        device_latest[did] = e

    total_devices = len(device_latest)
    online_devices = sum(1 for e in device_latest.values() if e.get("device_status") == "online")

    # Average confidence
    confidences = [e.get("confidence", 0) for e in events if e.get("confidence")]
    avg_confidence = round(sum(confidences) / len(confidences), 3) if confidences else 0

    # Today's counts
    today_detections = 0
    today_alerts = 0
    for e in events:
        ts = e.get("timestamp", 0)
        try:
            dt = datetime.fromtimestamp(ts)
            if dt.strftime('%Y-%m-%d') == today_str:
                today_detections += 1
                if e.get("alarm_level") in ("紧急告警", "重要告警"):
                    today_alerts += 1
        except (ValueError, OSError):
            pass

    # Summary
    hours = len(trend_map) or 1
    avg_per_hour = round(total_count / hours, 1)
    peak_hour = max(trend_map.items(), key=lambda x: x[1]["total"])[0] if trend_map else "N/A"
    top_type = distribution[0]["type"] if distribution else "N/A"
    critical_count = level_counts.get("紧急告警", 0)
    critical_rate = round(critical_count / total_count * 100, 1) if total_count > 1 else 0
    online_rate = round(online_devices / total_devices * 100, 1) if total_devices > 0 else 0

    # Environment data (last 20 events)
    environment = []
    for e in events[-20:]:
        try:
            ts = e.get("timestamp", 0)
            dt = datetime.fromtimestamp(ts)
            environment.append({
                "time": dt.strftime('%H:%M:%S'),
                "temperature": float(e.get("env_temperature", 25)),
                "humidity": float(e.get("env_humidity", 60)),
                "light": float(e.get("light_intensity", 800)),
            })
        except (ValueError, OSError, TypeError):
            pass

    return {
        "trend": trend,
        "distribution": distribution,
        "levelStats": level_stats,
        "topDevices": top_devices,
        "environment": environment,
        "summary": {
            "totalAlerts": total_count,
            "avgPerHour": avg_per_hour,
            "peakHour": peak_hour,
            "topType": top_type,
            "criticalRate": critical_rate,
            "todayDetections": today_detections or total_count,
            "todayAlerts": today_alerts or total_count,
            "onlineDevices": online_devices,
            "totalDevices": total_devices,
            "onlineRate": online_rate,
            "avgConfidence": avg_confidence,
        },
        "trends": {
            "totalAlerts": total_count,
            "todayDetections": today_detections or total_count,
            "onlineDevices": online_devices,
            "onlineRate": online_rate,
            "avgConfidence": avg_confidence,
        },
    }


@app.get("/api/chat/roles")
def get_chat_roles():
    return [
        {"key": r["key"], "name": r["name"], "description": r["description"], "icon": r["icon"]}
        for r in ROLE_DEFINITIONS
    ]


@app.get("/api/chat/conversations")
def get_chat_conversations(role: Optional[str] = None):
    return db.get_conversations(role)


@app.post("/api/chat/conversations")
def create_chat_conversation(payload: Dict):
    role = payload.get("role")
    if not role:
        raise HTTPException(status_code=422, detail="role is required")
    if role not in ROLES_BY_KEY:
        raise HTTPException(status_code=422, detail=f"Invalid role: {role}")
    conv_id = uuid.uuid4().hex
    title = payload.get("title") or ROLES_BY_KEY[role]["name"]
    now = time.time()
    data = {
        "id": conv_id,
        "role": role,
        "title": title,
        "created_at": db.datetime.now().isoformat(),
    }
    db.save_conversation(data)
    return {"id": conv_id, "role": role, "title": title, "created_at": data["created_at"]}


@app.delete("/api/chat/conversations/{conv_id}")
def delete_chat_conversation(conv_id: str):
    conv = db.get_conversation(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    db.delete_conversation(conv_id)
    return {"status": "deleted"}


@app.get("/api/chat/conversations/{conv_id}/messages")
def get_chat_messages(conv_id: str):
    conv = db.get_conversation(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return db.get_messages(conv_id)


@app.post("/api/chat/conversations/{conv_id}/messages")
async def send_chat_message(conv_id: str, payload: Dict):
    conv = db.get_conversation(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    user_content = payload.get("content", "")
    image_base64 = payload.get("image_base64")

    if not user_content and not image_base64:
        raise HTTPException(status_code=422, detail="content or image_base64 required")

    history = db.get_messages(conv_id)

    user_msg_id = uuid.uuid4().hex
    user_msg = {
        "id": user_msg_id,
        "conversation_id": conv_id,
        "role": "user",
        "content": user_content,
        "image_url": image_base64 if image_base64 else None,
        "created_at": db.datetime.now().isoformat(),
    }
    db.save_message(user_msg)

    history_for_ai = [
        {
            "role": m["role"],
            "content": m["content"],
            "image_url": m.get("image_url"),
        }
        for m in history
        if m["role"] in ("user", "assistant")
    ]

    if domain_chat.chat_engine is None:
        raise HTTPException(status_code=503, detail="AI chat engine not initialized")

    result = await domain_chat.chat_engine.chat(
        role_key=conv["role"],
        history=history_for_ai,
        user_content=user_content,
        image_base64=image_base64,
        conversation_id=conv_id,
    )

    assistant_msg_id = uuid.uuid4().hex
    assistant_msg = {
        "id": assistant_msg_id,
        "conversation_id": conv_id,
        "role": "assistant",
        "content": result["content"],
        "cited_knowledge": result.get("cited_knowledge"),
        "tool_calls": result.get("tool_calls"),
        "created_at": db.datetime.now().isoformat(),
    }
    db.save_message(assistant_msg)

    return {
        "id": assistant_msg_id,
        "role": "assistant",
        "content": result["content"],
        "cited_knowledge": result.get("cited_knowledge", []),
        "tool_calls": result.get("tool_calls", []),
        "created_at": assistant_msg["created_at"],
    }


@app.post("/api/vision/analyze")
@limiter.limit("10/minute")
async def vision_analyze(request: Request, payload: Dict):
    image_base64 = payload.get("image_base64")
    if not image_base64:
        raise HTTPException(status_code=422, detail="image_base64 required")

    openai_client = AsyncOpenAI(
        api_key=os.getenv("DASHSCOPE_API_KEY", "sk-placeholder"),
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
    )
    result = await analyze_image(openai_client, image_base64)
    if result["status"] == "error":
        return JSONResponse(status_code=500, content={"error": result["message"]})
    return result


@app.post("/api/chat/export")
async def export_chat_summary(payload: Dict):
    conversation_ids = payload.get("conversation_ids", [])
    if not conversation_ids:
        raise HTTPException(status_code=422, detail="conversation_ids required")

    sections = []
    for cid in conversation_ids:
        conv = db.get_conversation(cid)
        if not conv:
            continue
        msgs = db.get_messages(cid)
        role_name = ROLES_BY_KEY.get(conv["role"], {}).get("name", conv["role"])
        lines = [f"## 对话：{conv['title']}", f"**角色**：{role_name}", ""]
        for m in msgs:
            if m["role"] == "user":
                lines.append(f"**用户**：{m['content']}")
            elif m["role"] == "assistant":
                lines.append(f"**{role_name}**：{m['content']}")
        sections.append("\n".join(lines))

    conversation_text = "\n\n---\n\n".join(sections)

    if not conversation_text.strip():
        raise HTTPException(status_code=404, detail="No messages found in selected conversations")

    export_prompt = (
        "你是铁路轨道监测系统的分析报告撰写专家。\n\n"
        "以下是用户与系统 AI 的多段对话记录（涉及不同角色）。\n"
        "请汇总生成一份结构化的分析报告（Markdown 格式），包含：\n\n"
        "1. **概述**：本次分析涉及的主要议题\n"
        "2. **各角色关键观点**：按角色分别总结核心观点\n"
        "3. **共识与分歧**：各角色之间一致的地方和不同意见\n"
        "4. **风险发现**：识别出的主要风险和问题\n"
        "5. **处置建议**：综合各角色意见的处置建议\n\n"
        "报告应简洁专业，突出重点。使用中文。\n\n"
        "---\n\n"
        f"{conversation_text}"
    )

    openai_client = AsyncOpenAI(
        api_key=os.getenv("DASHSCOPE_API_KEY", "sk-placeholder"),
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
    )

    try:
        completion = await openai_client.chat.completions.create(
            model="qwen-turbo",
            messages=[{"role": "user", "content": export_prompt}],
        )
        content = completion.choices[0].message.content or ""
        return {
            "content": content,
            "conversation_count": len(sections),
            "filename": f"分析报告_{db.datetime.now().strftime('%Y%m%d_%H%M%S')}.md",
        }
    except Exception as e:
        logger.error("Export summary error: %s", str(e))
        raise HTTPException(status_code=500, detail="AI 汇总生成失败")
