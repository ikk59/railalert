"""数据分析路由：Dashboard 图表聚合（聚合逻辑在 domain.metrics）。"""
from fastapi import APIRouter

from domain.metrics import compute_dashboard_analytics
from storage.repository import detection_repo

router = APIRouter()


@router.get("/api/analytics")
def get_analytics():
    """Return aggregated analytics data for dashboard charts."""
    return compute_dashboard_analytics(detection_repo.get_all())
