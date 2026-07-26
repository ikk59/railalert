"""Agent 路由：Agent 注册表 API。"""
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
