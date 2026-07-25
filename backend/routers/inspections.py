"""巡检路由：任务列表 + Agent 智能调度建议。"""
from typing import List

from fastapi import APIRouter

from domain.inspection_scheduling import compute_scheduling
from models import Inspection
from storage.inspection_repository import inspection_repo
from storage.repository import detection_repo

router = APIRouter()


@router.get("/api/inspections", response_model=List[Inspection])
def get_inspections():
    return inspection_repo.get_all()


@router.get("/api/inspections/scheduling")
def get_inspection_scheduling():
    """Agent 智能调度建议：按区段聚合告警热度 + 比对巡检覆盖。"""
    return compute_scheduling(detection_repo.get_all(), inspection_repo.get_all())
