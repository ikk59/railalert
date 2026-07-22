"""Data cleanup / retention utilities for the rail_ai database.

Provides time-based retention pruning so the SQLite database does not grow
without bound during long-running demo sessions. Detection data, agent
decisions and chat history are pruned independently; inspections and
knowledge items are never auto-deleted (they hold lasting business value).
"""
import logging
from datetime import datetime, timedelta
from typing import Any, Dict

import db

logger = logging.getLogger(__name__)


def cleanup_old_data(retention_days: int = 7) -> Dict[str, Any]:
    """Delete detections / overrides / decisions older than ``retention_days``.

    ``alert_overrides`` are only removed when their ``alarm_id`` no longer
    appears in any remaining detection, so a still-relevant override is never
    orphaned prematurely.
    """
    cutoff = (datetime.now() - timedelta(days=retention_days)).isoformat()
    conn = db._get_conn()
    try:
        deleted_detections = conn.execute(
            "DELETE FROM detections WHERE created_at < ?", (cutoff,)
        ).rowcount

        deleted_overrides = conn.execute(
            """
            DELETE FROM alert_overrides
            WHERE alarm_id NOT IN (
                SELECT DISTINCT json_extract(data, '$.alarm_id') FROM detections
            )
            """
        ).rowcount

        deleted_decisions = conn.execute(
            "DELETE FROM agent_decisions WHERE created_at < ?", (cutoff,)
        ).rowcount

        conn.commit()
    finally:
        conn.close()

    result = {
        "deleted_detections": deleted_detections,
        "deleted_overrides": deleted_overrides,
        "deleted_decisions": deleted_decisions,
        "cutoff": cutoff,
    }
    logger.info("Data cleanup (retention=%dd): %s", retention_days, result)
    return result


def cleanup_conversations(retention_days: int = 30) -> Dict[str, Any]:
    """Delete conversations (and their messages) older than ``retention_days``."""
    cutoff = (datetime.now() - timedelta(days=retention_days)).isoformat()
    conn = db._get_conn()
    try:
        deleted_messages = conn.execute(
            "DELETE FROM messages WHERE conversation_id IN "
            "(SELECT id FROM conversations WHERE updated_at < ?)",
            (cutoff,),
        ).rowcount

        deleted_conversations = conn.execute(
            "DELETE FROM conversations WHERE updated_at < ?", (cutoff,)
        ).rowcount

        conn.commit()
    finally:
        conn.close()

    result = {
        "deleted_conversations": deleted_conversations,
        "deleted_messages": deleted_messages,
        "cutoff": cutoff,
    }
    logger.info("Conversation cleanup (retention=%dd): %s", retention_days, result)
    return result


def vacuum_db() -> None:
    """Reclaim disk space after deletions."""
    conn = db._get_conn()
    try:
        conn.execute("VACUUM")
    finally:
        conn.close()


def run_full_cleanup(
    detection_retention_days: int = 7,
    conversation_retention_days: int = 30,
) -> Dict[str, Any]:
    """Run all cleanup routines and reclaim space via VACUUM."""
    result: Dict[str, Any] = {}
    result.update(cleanup_old_data(detection_retention_days))
    result.update(cleanup_conversations(conversation_retention_days))
    vacuum_db()
    result["vacuum"] = True
    return result
