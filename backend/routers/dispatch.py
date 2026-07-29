"""巡检调度仪表盘路由：Dispatch Queue / Specs / Equipment / Schedule。"""
from typing import Dict, List, Union

from fastapi import APIRouter

from domain.dispatch_mapper import (
    build_equipment_list,
    build_subject_specs,
    map_inspections_to_dispatch,
    map_inspections_to_schedule,
)
from models import DispatchTask, EquipmentItem, ScheduleEvent, SubjectSpecs
from storage.inspection_repository import inspection_repo

router = APIRouter(prefix="/api/dispatch", tags=["dispatch"])


@router.get("/tasks", response_model=List[DispatchTask])
def get_dispatch_tasks():
    inspections = inspection_repo.get_all()
    return map_inspections_to_dispatch(inspections)


@router.get("/specs/{subject_id}", response_model=SubjectSpecs)
def get_subject_specs(subject_id: str):
    specs = build_subject_specs(subject_id)
    if specs is None:
        return SubjectSpecs(subject_id=subject_id, unit_type="Worker")
    return specs


@router.get("/equipment", response_model=List[EquipmentItem])
def get_equipment():
    return build_equipment_list()


@router.get("/schedule", response_model=List[ScheduleEvent])
def get_dispatch_schedule():
    inspections = inspection_repo.get_all()
    return map_inspections_to_schedule(inspections)