"""Repository pattern for inspection task persistence."""
from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

import db

logger = logging.getLogger(__name__)


class InspectionRepository:
    """Read wrapper for the `inspections` table (seed writes go through db directly)."""

    def get_all(self) -> List[Dict[str, Any]]:
        """Return every persisted inspection task in creation order."""
        return db.get_all_inspections()

    def get_by_id(self, task_id: str) -> Optional[Dict[str, Any]]:
        """Return a single inspection task by its primary-key id, or None."""
        return db.get_inspection_by_id(task_id)


inspection_repo = InspectionRepository()
