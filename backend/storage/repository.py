"""Repository pattern over the SQLite-backed :mod:`db` module.

Scope note: detection events (with read-time alert/agent override merging) go
through this repository. Other tables (knowledge, conversations, stats) are
accessed via :mod:`db` directly — see routers/* for the actual usage split.
"""
from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

import db

logger = logging.getLogger(__name__)


class DetectionRepository:
    """CRUD-style wrapper for the `detections` table.

    Methods are intentionally thin: they delegate to :mod:`db` and add no
    business logic. Future optimizations (caching, COUNT(*), indexes, WAL
    mode) belong here, not in route handlers.
    """

    def save(self, data: Dict[str, Any]) -> None:
        """Persist a single detection event. Thread-safe (SQLite short connection)."""
        db.save_data(data)

    def get_all(self) -> List[Dict[str, Any]]:
        """Return every persisted event in insertion order."""
        return self._apply_overrides(db.get_all_data())

    def get_latest(self) -> Optional[Dict[str, Any]]:
        """Return the most recent event, or ``None`` when the table is empty."""
        data = db.get_latest_data()
        if data is None:
            return None
        merged = self._apply_overrides([data])
        return merged[0]

    def count(self) -> int:
        """Number of persisted events. O(1) via ``SELECT COUNT(*)``."""
        return db.count_data()

    def set_alert_status(self, alarm_id: str, status: str) -> Optional[Dict[str, Any]]:
        """Apply a status override and return the merged event, or None if alarm_id not found."""
        if not self._alarm_exists(alarm_id):
            return None
        db.set_alert_override(alarm_id, status)
        for event in reversed(self.get_all()):
            if event.get("alarm_id") == alarm_id:
                return event
        return None

    def set_agent_suggestion(self, alarm_id: str, action: str, confidence: float, reasoning: str, source: str) -> None:
        """Set Agent suggestion on an alert."""
        db.set_agent_suggestion(alarm_id, action, confidence, reasoning, source)

    def get_all_with_agent(self) -> List[Dict[str, Any]]:
        """Return all events merged with alert overrides and agent suggestions."""
        return self._apply_overrides(db.get_all_data())

    def _compute_review_status(self, override: Dict[str, Any]) -> Optional[str]:
        """Compute review status from override fields."""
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
        """Merge manual alert overrides into the raw detection stream at read time."""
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
        """Collapse duplicate ``alarm_id`` rows, keeping the latest occurrence.

        Demo-mode restarts (counter reset) can insert the same ``alarm_id`` more
        than once. Order is preserved as insertion order (events come back
        ``ORDER BY id``), so the last occurrence is the newest. Events without an
        ``alarm_id`` are always kept.
        """
        last_index: Dict[str, int] = {}
        for i, e in enumerate(events):
            aid = e.get("alarm_id")
            if aid:
                last_index[aid] = i
        keep = set(last_index.values())
        return [e for i, e in enumerate(events) if not e.get("alarm_id") or i in keep]

    def _alarm_exists(self, alarm_id: str) -> bool:
        """Check whether a detection with the given alarm_id exists.

        Note: O(n) scan. At scale this should be backed by an alarm_id index.
        """
        return any(e.get("alarm_id") == alarm_id for e in db.get_all_data())


detection_repo = DetectionRepository()
