from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict


AlertStatus = Literal["未确认", "已确认"]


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


class AIAnalyzeRequest(BaseModel):
    eventData: DetectionData
    userMessage: str = "请帮我评估当前的告警详情，并预测后续可能发生的影响，给出排障建议。"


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
    category: str
    tags: List[str]
    description: str
    status: str
    model_config = ConfigDict(extra="allow")


class KnowledgeCollection(BaseModel):
    devices: List[KnowledgeItem]
    repairs: List[KnowledgeItem]
    regulations: List[KnowledgeItem]
    cases: List[KnowledgeItem]


AgentAction = Literal["confirm", "ignore", "escalate"]
ReviewAction = Literal["approve", "override", "dismiss"]


class AgentDecision(BaseModel):
    id: str
    alarm_id: str
    source: Literal["rule", "ai"]
    action: AgentAction
    confidence: float
    reasoning: str
    human_action: Optional[ReviewAction] = None
    human_notes: Optional[str] = None
    created_at: str


class AlertReviewRequest(BaseModel):
    action: ReviewAction
    notes: Optional[str] = None


class AgentStats(BaseModel):
    today_total: int
    pending_review: int
    approved: int
    overridden: int
    dismissed: int
    rule_count: int
    ai_count: int
    avg_confidence: float
