"""Repository pattern for knowledge base persistence."""
from __future__ import annotations

import logging
from typing import Any, Dict, List

import db

logger = logging.getLogger(__name__)


class KnowledgeRepository:
    """CRUD-style wrapper for the `knowledge_items` table."""

    def save(self, data: Dict[str, Any], bucket: str = None) -> None:
        """Persist a single knowledge item.

        ``bucket`` is the storage grouping key (e.g. ``devices``). The item's
        own ``category`` label is preserved inside ``data``.
        """
        db.save_knowledge_item(data, bucket=bucket)

    def get_by_category(self, category: str) -> List[Dict[str, Any]]:
        """Return knowledge items for a specific category."""
        return db.get_knowledge_by_category(category)

    def get_all(self) -> Dict[str, List[Dict[str, Any]]]:
        """Return all knowledge items grouped by category."""
        return db.get_all_knowledge()


knowledge_repo = KnowledgeRepository()
