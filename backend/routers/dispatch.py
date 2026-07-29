"""巡检调度仪表盘路由：Dispatch Queue / Specs / Equipment / Schedule。"""
from datetime import datetime
from typing import Dict, List, Union

import db
from fastapi import APIRouter, HTTPException

from domain.dispatch_mapper import (
    build_equipment_list,
    build_subject_specs,
    create_inspection_from_request,
    map_inspections_to_dispatch,
    map_inspections_to_schedule,
    next_equipment_status,
    replan_schedules,
)
from models import (
    ApplySuggestionRequest,
    CreateDispatchTaskRequest,
    DispatchTask,
    EquipmentItem,
    ScheduleEvent,
    ScheduleUpdateRequest,
    SubjectSpecs,
)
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


@router.post("/tasks", response_model=DispatchTask, status_code=201)
def create_dispatch_task(req: CreateDispatchTaskRequest):
    inspection = create_inspection_from_request(
        line_type=req.lineType,
        assignee_name=req.assigneeName,
        role_type=req.roleType,
        mileage_range=req.mileageRange,
        priority=req.priority,
    )
    db.save_inspection(inspection)
    return map_inspections_to_dispatch([inspection])[0]


@router.put("/equipment/{eq_id}", response_model=EquipmentItem)
def toggle_equipment(eq_id: str):
    current = next((e for e in build_equipment_list() if e.id == eq_id), None)
    if current is None:
        raise HTTPException(status_code=404, detail="Equipment not found")
    db.set_equipment_override(eq_id, next_equipment_status(current.status))
    return next(e for e in build_equipment_list() if e.id == eq_id)


@router.put("/schedule/{sched_id}", response_model=ScheduleEvent)
def update_schedule_item(sched_id: str, req: ScheduleUpdateRequest):
    insp_id = sched_id.removeprefix("sched-")
    inspection = inspection_repo.get_by_id(insp_id)
    if inspection is None:
        raise HTTPException(status_code=404, detail="Schedule item not found")
    try:
        start_dt = datetime.strptime(inspection["planned_start"], "%Y-%m-%d %H:%M")
        end_dt = datetime.strptime(inspection["planned_end"], "%Y-%m-%d %H:%M")
        start_t = datetime.strptime(req.start_time, "%H:%M").time()
        end_t = datetime.strptime(req.end_time, "%H:%M").time()
    except (ValueError, TypeError, KeyError):
        raise HTTPException(status_code=400, detail="Invalid time format")
    inspection["planned_start"] = datetime.combine(start_dt.date(), start_t).strftime("%Y-%m-%d %H:%M")
    inspection["planned_end"] = datetime.combine(end_dt.date(), end_t).strftime("%Y-%m-%d %H:%M")
    db.save_inspection(inspection)
    events = map_inspections_to_schedule([inspection])
    if not events:
        raise HTTPException(status_code=404, detail="Schedule event outside display window")
    return events[0]


@router.post("/schedule/replan", response_model=List[ScheduleEvent])
def replan_dispatch_schedule():
    replan_schedules()
    return map_inspections_to_schedule(inspection_repo.get_all())


@router.post("/suggestions/apply", response_model=DispatchTask, status_code=201)
def apply_suggestion(req: ApplySuggestionRequest):
    inspection = create_inspection_from_request(
        line_type=req.rail_section,
        assignee_name="无人机-01",
        role_type="DRONE",
        mileage_range="K100~K110",
        priority=req.priority,
    )
    inspection["title"] = f"{req.rail_section} {req.suggested_action}"
    db.save_inspection(inspection)
    return map_inspections_to_dispatch([inspection])[0]