from typing import List, Optional, Dict

from fastapi import FastAPI, HTTPException, Request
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
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from mqtt_client import MQTTSubscriber
from storage.repository import detection_repo
from storage.inspection_repository import inspection_repo
from storage.knowledge_repository import knowledge_repo
from storage.decision_repository import decision_repo
from ingestion.sse_handler import sse_broker
from domain import ai as domain_ai
from domain import agent as domain_agent
from domain.metrics import metrics
from domain.detection import detection_service
from domain.ai import AIAnalyzer
from domain.agent import AgentEngine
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
        logger.info("收到MQTT数据 alarm_id=%s", data.get("alarm_id", "unknown"))

        data = detection_service.process_incoming(data)
        detection_repo.save(data)
        metrics["mqtt_msgs_total"] += 1

        loop = sse_broker._loop
        if loop and loop.is_running():
            asyncio.run_coroutine_threadsafe(_process_agent_analysis(data), loop)
        else:
            logger.warning("Agent 分析跳过：事件循环不可用")

        sse_broker.broadcast(data)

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
        
        decision_repo.save(
            alarm_id=decision.alarm_id,
            source=decision.source,
            action=decision.action,
            confidence=decision.confidence,
            reasoning=decision.reasoning,
        )
        
        detection_repo.set_agent_suggestion(
            alarm_id=alarm_id,
            action=decision.action,
            confidence=decision.confidence,
            reasoning=decision.reasoning,
            source=decision.source,
        )
        
        metrics["agent_decisions_total"] += 1
        logger.info("Agent 分析完成 alarm_id=%s action=%s confidence=%.2f", 
                   alarm_id, decision.action, decision.confidence)
        
        merged = detection_repo.get_all_with_agent()
        for event in merged:
            if event.get("alarm_id") == alarm_id:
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


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("铁路轨道异常检测系统启动")
    db.seed_initial_data()
    sse_broker.bind(asyncio.get_running_loop())
    openai_client = AsyncOpenAI(
        api_key=os.getenv("DASHSCOPE_API_KEY", "sk-placeholder"),
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
    )
    domain_ai.ai_analyzer = AIAnalyzer(openai_client, "qwen-plus")
    domain_agent.agent_engine = AgentEngine(openai_client, "qwen-plus")
    subscriber = MQTTSubscriber(on_message_callback=on_mqtt_message)
    subscriber.start()
    yield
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


@app.get("/api/knowledge", response_model=KnowledgeCollection)
def get_knowledge():
    return knowledge_repo.get_all()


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
        "override": "已确认",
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
    return {
        "status": "healthy",
        "version": app.version,
        "uptime_seconds": round(time.monotonic() - START_TIME, 2),
        "data_count": detection_repo.count(),
        "sse_clients": sse_broker.subscriber_count,
        "counters": metrics.snapshot(),
    }


@app.get("/api/analytics")
def get_analytics():
    """Return aggregated analytics data for dashboard charts."""
    from datetime import datetime
    from collections import defaultdict

    events = detection_repo.get_all()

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

    # Summary
    hours = len(trend_map) or 1
    avg_per_hour = round(total_count / hours, 1)
    peak_hour = max(trend_map.items(), key=lambda x: x[1]["total"])[0] if trend_map else "N/A"
    top_type = distribution[0]["type"] if distribution else "N/A"
    critical_count = level_counts.get("紧急告警", 0)
    critical_rate = round(critical_count / total_count * 100, 1)

    return {
        "trend": trend,
        "distribution": distribution,
        "levelStats": level_stats,
        "summary": {
            "totalAlerts": total_count,
            "avgPerHour": avg_per_hour,
            "peakHour": peak_hour,
            "topType": top_type,
            "criticalRate": critical_rate,
        },
    }
