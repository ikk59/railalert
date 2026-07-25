"""基础事件流路由：根信息、最近事件、SSE 实时流、健康检查。"""
import asyncio
import json
import logging
import time

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from domain.metrics import metrics
from ingestion.sse_handler import sse_broker
from storage.repository import detection_repo

logger = logging.getLogger(__name__)

router = APIRouter()

START_TIME = time.monotonic()


@router.get("/")
def root():
    return {"message": "铁路轨道异常检测系统 API", "status": "running"}


@router.get("/api/events/recent")
def get_recent_events():
    all_data = detection_repo.get_all()
    return all_data[-50:] if all_data else []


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


@router.get("/api/stream")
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


@router.get("/health")
def health_check(request: Request):
    from mqtt_client import get_subscriber

    sub = get_subscriber()
    mqtt_connected = sub.connected if sub else False

    return {
        "status": "healthy",
        "version": request.app.version,
        "uptime_seconds": round(time.monotonic() - START_TIME, 2),
        "data_count": detection_repo.count(),
        "sse_clients": sse_broker.subscriber_count,
        "mqtt_connected": mqtt_connected,
        "counters": metrics.snapshot(),
    }
