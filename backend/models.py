from pydantic import BaseModel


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
