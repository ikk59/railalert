"""Agent 路由：Agent 注册表 API。"""
import db
from fastapi import APIRouter

from domain.orchestrator import AGENT_REGISTRY, PIPELINE_ORDER

router = APIRouter()


@router.get("/api/agents")
def get_agents():
    """Get Agent registry with metadata for all 4 agents."""
    return {
        "agents": [
            {
                "id": spec.id,
                "name": spec.name,
                "color": spec.color,
                "description": spec.description,
                "uses_llm": spec.uses_llm,
            }
            for spec in (AGENT_REGISTRY[aid] for aid in PIPELINE_ORDER)
        ]
    }


@router.get("/api/agents/metrics")
def get_agent_metrics():
    """Get rich Agent metrics for AgentHeaderCards."""
    counts = db.get_agent_metrics_counts()
    metrics_list = []
    for aid in PIPELINE_ORDER:
        spec = AGENT_REGISTRY[aid]
        count = counts.get(aid, 0)
        status = "idle"
        if count > 0:
            status = "active"
        metrics_list.append({
            "id": spec.id,
            "name": spec.name,
            "color": spec.color,
            "description": spec.description,
            "role_title": spec.role_title,
            "quick_action_label": spec.quick_action_label,
            "quick_prompt": spec.quick_prompt,
            "metrics": spec.metrics,
            "count": count,
            "status": status,
        })
    return {"metrics": metrics_list}
