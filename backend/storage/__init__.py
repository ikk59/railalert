"""Data access layer for railway detection events.

Exposes :class:`detection_repo` (a module-level singleton) as the only entry
point for storage operations. Backed by SQLite via :mod:`db`; swap to MySQL
or add caching later by replacing this module's implementation only.
"""

from .repository import detection_repo, DetectionRepository
from .inspection_repository import inspection_repo, InspectionRepository
from .knowledge_repository import knowledge_repo, KnowledgeRepository
from .decision_repository import decision_repo, DecisionRepository

__all__ = [
    "detection_repo",
    "DetectionRepository",
    "inspection_repo",
    "InspectionRepository",
    "knowledge_repo",
    "KnowledgeRepository",
    "decision_repo",
    "DecisionRepository",
]
