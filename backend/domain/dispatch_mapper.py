"""将现有 Inspection 数据映射为 Maestro 仪表盘所需的 Dispatch 格式。"""
from __future__ import annotations

import json
import os
import re
from datetime import datetime
from typing import Dict, List, Optional, Tuple

from models import (
    DispatchDriver,
    DispatchTask,
    EquipmentItem,
    Inspection,
    ScheduleEvent,
    SubjectSpecs,
)

_CONFIG_PATH = os.path.join(
    os.path.dirname(__file__), "..", "data", "seed", "dispatch_config.json"
)


def _load_config() -> dict:
    with open(_CONFIG_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _parse_area(area: str) -> Tuple[str, str]:
    parts = area.split("~")
    if len(parts) == 2:
        return parts[0].strip(), parts[1].strip()
    return area, area


def _area_distance(area: str) -> float:
    m = re.findall(r"K(\d+)", area)
    if len(m) >= 2:
        return abs(int(m[1]) - int(m[0]))
    return 0


def _map_status(insp: Inspection) -> str:
    if insp.status == "已取消":
        return "Completed"
    if insp.status == "已完成":
        return "Completed"
    if insp.status == "执行中":
        return "Inspecting" if insp.progress >= 80 else "OnPatrol"
    if insp.status == "待执行":
        return "Waiting"
    return "Waiting"


def _estimate_time_left(insp: Inspection) -> str:
    if insp.status in ("已完成", "已取消"):
        return "0m"
    if insp.status == "待执行":
        try:
            start = datetime.strptime(insp.planned_start, "%Y-%m-%d %H:%M")
            end = datetime.strptime(insp.planned_end, "%Y-%m-%d %H:%M")
            total_min = int((end - start).total_seconds() / 60)
            return f"{total_min}m"
        except (ValueError, TypeError):
            return "—"
    try:
        end = datetime.strptime(insp.planned_end, "%Y-%m-%d %H:%M")
        now = datetime.now()
        remaining = int((end - now).total_seconds() / 60)
        if remaining <= 0:
            return "0m"
        hours = remaining // 60
        mins = remaining % 60
        if hours > 0:
            return f"{hours}h {mins:02d}m"
        return f"{mins}m"
    except (ValueError, TypeError):
        return "—"


def _build_driver(insp: Inspection, config: dict) -> DispatchDriver:
    name = insp.assignee_name
    is_drone = insp.assignee_type == "无人机"
    code_map = config.get("worker_codes", {})
    phone_map = config.get("subject_phones", {})
    code = code_map.get(name, "W-00" if not is_drone else "DR-00")
    phone = phone_map.get(name, "N/A")
    label = f"{'Drone' if is_drone else 'Worker'} {name}"
    return DispatchDriver(
        name=name,
        code=code,
        avatar_url="",
        phone=phone,
        type="Drone" if is_drone else "Worker",
    )


def _dispatch_id(insp: Inspection) -> str:
    direction = "UP" if insp.rail_section == "上行线" else "DN"
    num = insp.id.replace("INSP-", "")
    return f"RL-{direction}-{num}"


def map_inspections_to_dispatch(inspections: List) -> List[DispatchTask]:
    config = _load_config()
    tasks: List[DispatchTask] = []
    for raw in inspections:
        insp = Inspection.model_validate(raw) if isinstance(raw, dict) else raw
        origin, destination = _parse_area(insp.area)
        dist = _area_distance(insp.area)
        is_drone = insp.assignee_type == "无人机"
        subject_type = "Drone" if is_drone else "Worker"
        line_direction = "Upbound" if insp.rail_section == "上行线" else "Downbound"
        driver = _build_driver(insp, config)

        if is_drone:
            speed = 45.0
            temp = 24.0
            fuel = 88
        else:
            speed = 4.0
            temp = 26.0
            fuel = 92

        if insp.status == "执行中":
            speed = speed * (1 + insp.progress / 100 * 0.3)
            fuel = max(20, fuel - insp.progress // 3)

        tasks.append(DispatchTask(
            id=_dispatch_id(insp),
            truck_id=driver.code,
            subject_type=subject_type,
            line_direction=line_direction,
            status=_map_status(insp),
            origin=origin,
            destination=destination,
            time_left=_estimate_time_left(insp),
            distance_km=float(dist),
            driver=driver,
            progress_percent=insp.progress,
            speed_kmh=round(speed, 1),
            temperature_c=temp,
            fuel_percent=fuel,
            signal_quality="5G • 98%" if is_drone else "Line Radio",
            next_stop=destination,
            last_updated="Just now" if insp.status == "执行中" else "—",
            related_inspection_id=insp.id,
        ))
    return tasks


def build_subject_specs(subject_id: Optional[str] = None) -> Optional[object]:
    config = _load_config()
    specs_data = config.get("subject_specs", {})
    result: Dict[str, SubjectSpecs] = {}
    for sid, data in specs_data.items():
        result[sid] = SubjectSpecs(subject_id=sid, **data)
    if subject_id:
        return result.get(subject_id)
    return result


def build_equipment_list() -> List[EquipmentItem]:
    config = _load_config()
    items = config.get("equipment", [])
    return [EquipmentItem(**item) for item in items]


def _schedule_color(insp: Inspection) -> str:
    is_drone = insp.assignee_type == "无人机"
    is_upbound = insp.rail_section == "上行线"
    if insp.priority == "高":
        return "orange"
    if is_drone and is_upbound:
        return "blue"
    if is_drone and not is_upbound:
        return "cyan"
    if not is_drone and is_upbound:
        return "lime"
    return "blue"


def _subject_id_for_schedule(insp: Inspection, config: dict) -> str:
    code_map = config.get("worker_codes", {})
    unit_map = config.get("schedule_unit_map", {})
    code = code_map.get(insp.assignee_name, "W-00")
    return unit_map.get(code, code)


def map_inspections_to_schedule(inspections: List) -> List[ScheduleEvent]:
    config = _load_config()
    events: List[ScheduleEvent] = []
    for raw in inspections:
        insp = Inspection.model_validate(raw) if isinstance(raw, dict) else raw
        if insp.status in ("已取消",):
            continue
        try:
            start_dt = datetime.strptime(insp.planned_start, "%Y-%m-%d %H:%M")
            end_dt = datetime.strptime(insp.planned_end, "%Y-%m-%d %H:%M")
        except (ValueError, TypeError):
            continue

        today = datetime.now().date()
        start_date = start_dt.date()
        days_diff = (start_date - today).days
        if days_diff < -1 or days_diff > 2:
            continue

        start_hhmm = start_dt.strftime("%H:%M")
        end_hhmm = end_dt.strftime("%H:%M")
        subject_id = _subject_id_for_schedule(insp, config)

        short_title = f"{insp.rail_section} {insp.area.split('~')[0].strip()}"
        if insp.assignee_type == "无人机":
            short_title += f" {insp.assignee_name}"

        events.append(ScheduleEvent(
            id=f"sched-{insp.id}",
            subject_id=subject_id,
            title=short_title,
            start_time=start_hhmm,
            end_time=end_hhmm,
            color=_schedule_color(insp),
            rail_section=insp.rail_section,
            area=insp.area,
            assignee_name=insp.assignee_name,
            assignee_type="Drone" if insp.assignee_type == "无人机" else "Worker",
            status=_map_status(insp),
            priority=insp.priority,
        ))
    return events