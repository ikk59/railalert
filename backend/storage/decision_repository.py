"""Repository pattern for agent_decisions table."""
from __future__ import annotations

import logging
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

import db

logger = logging.getLogger(__name__)


class DecisionRepository:
    """CRUD-style wrapper for the `agent_decisions` table."""

    def save(
        self,
        alarm_id: str,
        source: str,
        action: str,
        confidence: float,
        reasoning: str,
        tool_calls: Optional[List[Dict]] = None,
        reasoning_steps: Optional[List[Dict]] = None,
        agent_id: str = "",
        sub_decisions: Optional[List[Dict]] = None,
    ) -> Dict[str, Any]:
        """Save a new Agent decision and return it."""
        decision_id = str(uuid.uuid4())
        created_at = datetime.now().isoformat()
        
        decision = {
            "id": decision_id,
            "alarm_id": alarm_id,
            "source": source,
            "action": action,
            "confidence": confidence,
            "reasoning": reasoning,
            "tool_calls": tool_calls or [],
            "reasoning_steps": reasoning_steps or [],
            "agent_id": agent_id,
            "sub_decisions": sub_decisions or [],
            "created_at": created_at,
        }
        
        db.save_agent_decision(decision)
        logger.info("Agent 决策已保存 alarm_id=%s source=%s action=%s", alarm_id, source, action)
        return decision

    def get_by_alarm(self, alarm_id: str) -> List[Dict[str, Any]]:
        """Get all decisions for a specific alarm_id."""
        return db.get_decisions_by_alarm(alarm_id)

    def update_human_action(self, decision_id: str, human_action: str, human_notes: Optional[str] = None) -> None:
        """Update a decision with human action."""
        db.update_decision_human_action(decision_id, human_action, human_notes)
        logger.info("人工审批已记录 decision_id=%s action=%s", decision_id, human_action)


decision_repo = DecisionRepository()
