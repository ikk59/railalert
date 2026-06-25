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
        return db.get_all_data()

    def get_latest(self) -> Optional[Dict[str, Any]]:
        """Return the most recent event, or ``None`` when the table is empty."""
        return db.get_latest_data()

    def count(self) -> int:
        """Number of persisted events. O(1) via ``SELECT COUNT(*)``."""
        return db.count_data()


detection_repo = DetectionRepository()
