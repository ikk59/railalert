"""Repository pattern for inspection task persistence."""
from __future__ import annotations

import logging
from typing import Any, Dict, List

import db

logger = logging.getLogger(__name__)


class InspectionRepository:
    """CRUD-style wrapper for the `inspections` table."""

    def save(self, data: Dict[str, Any]) -> None:
        """Persist a single inspection task."""
        db.save_inspection(data)

    def get_all(self) -> List[Dict[str, Any]]:
        """Return every persisted inspection task in creation order."""
        return db.get_all_inspections()


inspection_repo = InspectionRepository()
