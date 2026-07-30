"""告警与 Agent 路由：状态更新、审批、决策历史、相似案例、Agent 统计、数据清理。"""
import logging
from typing import Optional

from fastapi import APIRouter, HTTPException

import db
from domain import data_cleanup
from domain.metrics import metrics
from ingestion.sse_handler import sse_broker
from models import AlertReviewRequest, AlertStatusUpdate
from storage.decision_repository import decision_repo
from storage.repository import detection_repo

logger = logging.getLogger(__name__)

router = APIRouter()


@router.put("/api/alerts/{alarm_id}/status")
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


@router.get("/api/alerts")
def get_alerts(status: Optional[str] = None):
    """Get all alerts with Agent suggestions.

    Optional query param `status` filters by review_status:
    pending_review, approved, overridden, dismissed
    """
    alerts = detection_repo.get_all_with_agent()
    if status:
        alerts = [a for a in alerts if a.get("review_status") == status]
    return alerts


@router.get("/api/alerts/{alarm_id}/decisions")
def get_alert_decisions(alarm_id: str):
    """Get decision history timeline for a specific alert."""
    decisions = decision_repo.get_by_alarm(alarm_id)
    if not decisions:
        override = db.get_alert_override_with_agent(alarm_id)
        if not override:
            raise HTTPException(status_code=404, detail=f"alarm_id '{alarm_id}' 不存在")
    return decisions


def _char_overlap(a: str, b: str) -> float:
    """Containment ratio: shared characters over the shorter string's length."""
    sa, sb = set(a), set(b)
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / min(len(sa), len(sb))


@router.get("/api/alerts/{alarm_id}/similar-cases")
async def get_similar_cases(alarm_id: str):
    """Find Top-3 similar historical cases for an alert via vector search."""
    alerts = detection_repo.get_all_with_agent()
    target = next((a for a in alerts if a.get("alarm_id") == alarm_id), None)
    if not target:
        raise HTTPException(status_code=404, detail=f"alarm_id '{alarm_id}' 不存在")

    query_parts = []
    if target.get("foreign_body_type"):
        query_parts.append(str(target["foreign_body_type"]))
    if target.get("alarm_level"):
        query_parts.append(str(target["alarm_level"]))
    if target.get("install_position"):
        query_parts.append(str(target["install_position"]))
    query = " ".join(query_parts) if query_parts else "铁路异物告警"

    try:
        from domain.knowledge.vector_store import vector_store

        if vector_store:
            results = await vector_store.search(query, top_k=3, category="cases")
            if results:
                source_ids = [r["source"] for r in results if r.get("source")]
                db.increment_knowledge_reference_counts(source_ids)
                return {"items": results}
    except Exception as e:
        logger.warning("向量搜索失败，降级关键词匹配: %s", e)

    all_knowledge = db.get_all_knowledge()
    query_lower = query.lower()
    raw_terms = [t for t in query_lower.split() if t]
    query_terms = []
    for term in raw_terms:
        if any('\u4e00' <= ch <= '\u9fff' for ch in term):
            query_terms.extend([ch for ch in term if ch.strip()])
        else:
            query_terms.append(term)
    scored = []
    for entry in all_knowledge.get("cases", []):
        title = entry.get("title", "").lower()
        desc = entry.get("description", "").lower()
        tags = [t.lower() for t in entry.get("tags", [])]
        foreign_body = entry.get("foreign_body", "").lower()
        alarm_level = entry.get("alarm_level", "").lower()
        location = entry.get("location", "").lower()

        score = 0.0
        for rt in raw_terms:
            if foreign_body:
                score += _char_overlap(rt, foreign_body) * 0.35
            if alarm_level:
                score += _char_overlap(rt, alarm_level) * 0.2
            if location:
                score += _char_overlap(rt, location) * 0.2
            for tag in tags:
                overlap = _char_overlap(rt, tag)
                if overlap > 0:
                    score += overlap * 0.12
                    break
        for qt in query_terms:
            if qt in title:
                score += 0.05
            if qt in desc:
                score += 0.02
        if score > 0:
            score = round(min(score, 0.95), 3)
            scored.append((score, {
                "text": entry.get("description", "")[:100],
                "score": score,
                "source": entry.get("id", ""),
                "category": "cases",
                "title": entry.get("title", ""),
            }))
    scored.sort(key=lambda x: -x[0])
    return {"items": [item for _, item in scored[:3]]}


@router.get("/api/alerts/{alarm_id}/cited-knowledge")
def get_alert_cited_knowledge(alarm_id: str):
    """Return knowledge items actually cited by Agent decisions for this alarm."""
    alerts = detection_repo.get_all_with_agent()
    target = next((a for a in alerts if a.get("alarm_id") == alarm_id), None)
    if not target:
        raise HTTPException(status_code=404, detail=f"alarm_id '{alarm_id}' 不存在")

    cited_ids = db.get_knowledge_ids_cited_by_alarm(alarm_id)
    if not cited_ids:
        return {"items": []}

    items_data = db.get_knowledge_items_by_ids(cited_ids)
    items = []
    for entry in items_data:
        items.append({
            "id": entry.get("id"),
            "title": entry.get("title", ""),
            "category": entry.get("category", entry.get("bucket", "")),
            "reference_count": entry.get("reference_count", 0),
        })
    return {"items": items}


@router.post("/api/alerts/{alarm_id}/review")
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

    detection_repo.invalidate_cache()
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


@router.get("/api/agent/stats")
def get_agent_stats():
    """Get Agent statistics for today."""
    return db.get_agent_stats()


@router.post("/api/admin/cleanup")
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
