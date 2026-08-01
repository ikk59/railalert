"""应用入口：FastAPI 实例、中间件、MQTT/Demo 数据管线、生命周期管理。

HTTP 路由按业务域拆分到 routers/ 包：
- routers/events.py       根信息 / 最近事件 / SSE 流 / 健康检查
- routers/inspections.py  巡检任务 + 智能调度
- routers/dispatch.py     巡检仪表盘（调度队列/规格/装备/排班）
- routers/analytics.py    Dashboard 聚合
- routers/knowledge.py    知识库
- routers/alerts.py       告警 + Agent + 数据清理
- routers/chat.py         AI 对话
"""
import asyncio
import json
import logging
import os
import time
import uuid
from contextlib import asynccontextmanager
from contextvars import ContextVar
from datetime import datetime
from typing import Dict

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

load_dotenv()

import db
from domain import agent as domain_agent
from domain import chat_engine as domain_chat
from domain import data_cleanup
from domain.agent import AgentEngine
from domain.chat_engine import ChatEngine
from domain.demo_mode import run_demo_mode
from domain.demo_dispatch import run_demo_dispatch
from domain.metrics import metrics
from domain.tool_executor import execute_tool
from ingestion.sse_handler import sse_broker
from models import DetectionData
from mqtt_client import MQTTSubscriber
from openai_client import CHAT_MODEL, TEXT_MODEL, get_openai_client
from rate_limit import limiter
from routers import agents, alerts, analytics, auth, chat, dispatch, events, inspections, knowledge, voice
from storage.decision_repository import decision_repo
from storage.repository import detection_repo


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


def on_mqtt_message(client, userdata, msg):
    try:
        data = json.loads(msg.payload.decode())

        try:
            validated = DetectionData.model_validate(data)
            data = validated.model_dump()
        except Exception as ve:
            logger.warning("MQTT数据校验失败: %s", str(ve)[:120])

        logger.info("收到MQTT数据 alarm_id=%s", data.get("alarm_id", "unknown"))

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

        async def _on_progress(sub_decision):
            sse_broker.broadcast({
                "type": "agent_pipeline_progress",
                "alarm_id": alarm_id,
                "agent_id": sub_decision.agent_id,
                "agent_name": sub_decision.agent_name,
                "duration_ms": sub_decision.duration_ms,
                "status": sub_decision.status,
            })

        decision = await domain_agent.agent_engine.analyze(data, on_progress=_on_progress)

        saved = decision_repo.save(
            alarm_id=decision.alarm_id,
            source=decision.source,
            action=decision.action,
            confidence=decision.confidence,
            reasoning=decision.reasoning,
            tool_calls=decision.tool_calls,
            reasoning_steps=decision.reasoning_steps,
            agent_id="orchestrator" if decision.source == "orchestrator" else decision.source,
            sub_decisions=decision.sub_decisions,
        )

        # Save individual sub-decision rows for per-agent metrics counting
        for sub in decision.sub_decisions or []:
            sub_output = sub.get("output", {})
            db.save_agent_decision({
                "id": str(uuid.uuid4()),
                "alarm_id": alarm_id,
                "source": "sub_agent",
                "action": sub_output.get("suggested_action", sub_output.get("action", "")),
                "confidence": sub_output.get("confidence", 0),
                "reasoning": "",
                "tool_calls": sub.get("tool_calls", []),
                "reasoning_steps": sub.get("reasoning_steps", []),
                "agent_id": sub.get("agent_id", ""),
                "sub_decisions": [],
                "created_at": datetime.now().isoformat(),
            })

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
    openai_client = get_openai_client()
    domain_agent.agent_engine = AgentEngine(openai_client, TEXT_MODEL)
    domain_chat.chat_engine = ChatEngine(openai_client, CHAT_MODEL)
    domain_chat.chat_engine.set_tool_executor(execute_tool)

    try:
        from domain.knowledge.embedding import init_embedding_service
        from domain.knowledge.vector_store import init_vector_store
        from domain.knowledge import vector_store as vs_module

        emb_service = await init_embedding_service(dashscope_client=openai_client)
        if emb_service:
            store = await init_vector_store(emb_service)
            if store:
                knowledge_items = db.get_all_knowledge_flat()
                indexed = await store.index_knowledge_items(knowledge_items)
                vs_module.vector_store = store
                logger.info("RAG 知识库初始化完成，新增索引 %d 条", indexed)
    except Exception as e:
        logger.warning("RAG 初始化失败，向量搜索不可用: %s", str(e))

    demo_mode = os.getenv("DEMO_MODE", "").lower() == "true"
    demo_dispatch_task = None
    if demo_mode:
        demo_task = asyncio.create_task(run_demo_mode(on_mqtt_message))
        demo_dispatch_task = asyncio.create_task(run_demo_dispatch())
        logger.info("Demo Mode 已启用（模拟数据流 + 巡检推演）")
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

    if demo_dispatch_task:
        demo_dispatch_task.cancel()
        try:
            await demo_dispatch_task
        except asyncio.CancelledError:
            pass
    logger.info("铁路轨道异常检测系统关闭")


app = FastAPI(
    title="铁路轨道异常检测系统",
    description="基于MQTT的铁路轨道异常检测数据流 + AI Agent 研判 + 实时可视化预警系统",
    version="4.3.2",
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

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.include_router(events.router)
app.include_router(inspections.router)
app.include_router(dispatch.router)
app.include_router(analytics.router)
app.include_router(knowledge.router)
app.include_router(alerts.router)
app.include_router(agents.router)
app.include_router(chat.router)
app.include_router(voice.router)
app.include_router(auth.router)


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
