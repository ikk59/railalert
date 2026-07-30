"""Repository pattern over the SQLite-backed :mod:`db` module.

Scope note: detection events (with read-time alert/agent override merging) go
through this repository. Other tables (knowledge, conversations, stats) are
accessed via :mod:`db` directly — see routers/* for the actual usage split.
"""
from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

import db

logger = logging.getLogger(__name__)

_CACHE_TTL = 1.0


class DetectionRepository:
    """CRUD-style wrapper for the `detections` table with short-TTL read cache."""

    def __init__(self):
        self._cache: Optional[List[Dict[str, Any]]] = None
        self._cache_ts: float = 0.0

    def _invalidate(self):
        self._cache = None
        self._cache_ts = 0.0

    def invalidate_cache(self):
        self._invalidate()

    def save(self, data: Dict[str, Any]) -> None:
        db.save_data(data)
        self._invalidate()

    def get_all(self) -> List[Dict[str, Any]]:
        return self._get_all_cached()

    def get_all_with_agent(self) -> List[Dict[str, Any]]:
        return self._get_all_cached()

    def _get_all_cached(self) -> List[Dict[str, Any]]:
        now = time.monotonic()
        if self._cache is not None and (now - self._cache_ts) < _CACHE_TTL:
            return self._cache
        result = self._apply_overrides(db.get_all_data())
        self._cache = result
        self._cache_ts = now
        return result

    def get_latest(self) -> Optional[Dict[str, Any]]:
        data = db.get_latest_data()
        if data is None:
            return None
        merged = self._apply_overrides([data])
        return merged[0]

    def count(self) -> int:
        return db.count_data()

    def set_alert_status(self, alarm_id: str, status: str) -> Optional[Dict[str, Any]]:
        if not db.alarm_exists(alarm_id):
            return None
        db.set_alert_override(alarm_id, status)
        self._invalidate()
        event = db.get_detection_by_alarm_id(alarm_id)
        if event is None:
            return None
        merged = self._apply_overrides([event])
        return merged[0]

    def set_agent_suggestion(self, alarm_id: str, action: str, confidence: float, reasoning: str, source: str) -> None:
        db.set_agent_suggestion(alarm_id, action, confidence, reasoning, source)
        self._invalidate()

    def _compute_review_status(self, override: Dict[str, Any]) -> Optional[str]:
        if override.get("decided_by") == "human":
            status = override.get("status", "")
            if status == "已确认":
                return "approved"
            elif status == "已忽略":
                return "dismissed"
            else:
                return "overridden"
        if override.get("agent_action") == "escalate":
            return "pending_review"
        return None

    def _apply_overrides(self, events: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        events = self._dedup_by_alarm_id(events)
        overrides = db.get_all_overrides_with_agent()
        if not overrides:
            return events
        override_map = {o["alarm_id"]: o for o in overrides}
        merged = []
        for event in events:
            aid = event.get("alarm_id")
            if aid and aid in override_map:
                override = override_map[aid]
                event = {
                    **event,
                    "alarm_status": override.get("status", event.get("alarm_status")),
                    "agent_action": override.get("agent_action"),
                    "agent_confidence": override.get("agent_confidence"),
                    "agent_reasoning": override.get("agent_reasoning"),
                    "agent_source": override.get("agent_source"),
                    "decided_by": override.get("decided_by"),
                    "review_status": self._compute_review_status(override),
                    "notes": override.get("notes"),
                    "resolved_at": override.get("resolved_at"),
                }
            merged.append(event)
        return merged

    def _dedup_by_alarm_id(self, events: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        last_index: Dict[str, int] = {}
        for i, e in enumerate(events):
            aid = e.get("alarm_id")
            if aid:
                last_index[aid] = i
        keep = set(last_index.values())
        return [e for i, e in enumerate(events) if not e.get("alarm_id") or i in keep]


detection_repo = DetectionRepository()
