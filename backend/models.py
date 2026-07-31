from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict


AlertStatus = Literal["未确认", "已确认", "已驳回", "已忽略"]


class AlertStatusUpdate(BaseModel):
    status: AlertStatus


class DetectionData(BaseModel):
    device_id: str
    device_name: str
    install_position: str
    rail_section: str
    detect_event: str
    foreign_body_type: str
    foreign_body_size: str
    foreign_body_position: str
    confidence: float
    algorithm_version: str
    alarm_id: str
    alarm_level: str
    alarm_status: str
    env_temperature: str
    env_humidity: str
    light_intensity: str
    device_status: str
    server_time: str
    timestamp: int


class InspectionResult(BaseModel):
    issues_found: int
    description: str
    images_count: int


class Inspection(BaseModel):
    id: str
    title: str
    rail_section: str
    area: str
    planned_start: str
    planned_end: str
    actual_start: Optional[str] = None
    actual_end: Optional[str] = None
    assignee_type: str
    assignee_name: str
    status: str
    priority: str
    progress: int
    result: Optional[InspectionResult] = None
    created_at: str


class KnowledgeItem(BaseModel):
    id: str
    title: str
    category: str = ""
    tags: List[str] = []
    description: str = ""
    status: str = ""
    model_config = ConfigDict(extra="allow")


class KnowledgeCollection(BaseModel):
    devices: List[KnowledgeItem]
    repairs: List[KnowledgeItem]
    regulations: List[KnowledgeItem]
    cases: List[KnowledgeItem]


ReviewAction = Literal["approve", "override", "dismiss"]


class DispatchDriver(BaseModel):
    name: str
    code: str
    avatar_url: str = ""
    phone: str = ""
    type: str = ""


class DispatchTask(BaseModel):
    id: str
    truck_id: str
    subject_type: str
    line_direction: str
    status: str
    origin: str
    destination: str
    time_left: str = ""
    distance_km: float = 0
    driver: DispatchDriver
    progress_percent: int = 0
    speed_kmh: float = 0
    temperature_c: float = 0
    fuel_percent: int = 0
    signal_quality: str = ""
    next_stop: str = ""
    last_updated: str = ""
    related_inspection_id: str = ""


class SubjectSpecs(BaseModel):
    subject_id: str
    unit_type: str
    payload_kg: float = 0
    coverage_km: float = 0
    distance_today_km: float = 0
    utilization_percent: int = 0
    documents: Dict[str, bool] = {}


class EquipmentItem(BaseModel):
    id: str
    code: str
    label: str = ""
    type: str = ""
    status: str = ""


class ScheduleEvent(BaseModel):
    id: str
    subject_id: str
    title: str
    start_time: str
    end_time: str
    color: str = "blue"
    rail_section: str = ""
    area: str = ""
    assignee_name: str = ""
    assignee_type: str = ""
    status: str = ""
    priority: str = ""


class AlertReviewRequest(BaseModel):
    action: ReviewAction
    notes: Optional[str] = None


class CreateDispatchTaskRequest(BaseModel):
    lineType: str
    assigneeName: str
    roleType: str
    mileageRange: str
    priority: str = "中"


class ScheduleUpdateRequest(BaseModel):
    start_time: str
    end_time: str


class ApplySuggestionRequest(BaseModel):
    rail_section: str
    suggested_action: str
    priority: str = "高"
