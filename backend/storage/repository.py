"""Repository pattern over the SQLite-backed :mod:`db` module.

This is the single entry point the rest of the backend should use for
detection event persistence. The raw :mod:`db` module remains available for
direct access (and for tests) but new code must go through this class.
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
        events = db.get_all_data()
        overrides = db.get_all_overrides_with_agent()
        override_map = {o["alarm_id"]: o for o in overrides}
        
        result = []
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
            result.append(event)
        return result

    def _compute_review_status(self, override: Dict[str, Any]) -> str:
        """Compute review status from override fields."""
        if override.get("decided_by") == "human":
            status = override.get("status", "")
            if status == "已确认":
                return "approved"
            elif status == "已忽略":
                return "dismissed"
            else:
                return "overridden"
        elif override.get("decided_by") == "agent":
            return "pending_review"
        return "pending_review"

    def _apply_overrides(self, events: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Merge manual alert overrides into the raw detection stream at read time."""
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

    def _alarm_exists(self, alarm_id: str) -> bool:
        """Check whether a detection with the given alarm_id exists.

        Note: O(n) scan. At scale this should be backed by an alarm_id index.
        """
        return any(e.get("alarm_id") == alarm_id for e in db.get_all_data())


detection_repo = DetectionRepository()
