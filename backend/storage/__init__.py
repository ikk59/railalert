"""Data access layer for railway detection events.

Exposes :class:`detection_repo` (a module-level singleton) as the only entry
point for storage operations. Backed by SQLite via :mod:`db`; swap to MySQL
or add caching later by replacing this module's implementation only.
"""

from .repository import detection_repo, DetectionRepository

__all__ = ["detection_repo", "DetectionRepository"]
