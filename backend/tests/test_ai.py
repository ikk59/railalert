"""Unit tests for /api/ai-analyze — Pydantic validation + mocked OpenAI call."""
from unittest.mock import AsyncMock, MagicMock


VALID_EVENT = {
    "device_id": "rail_cam_01",
    "device_name": "鲁班猫-01",
    "install_position": "K3+200",
    "rail_section": "京沪线上行",
    "detect_event": "异物入侵",
    "foreign_body_type": "落石",
    "foreign_body_size": "0.3m",
    "foreign_body_position": "左轨内侧",
    "confidence": 0.92,
    "algorithm_version": "v1.2",
    "alarm_id": "alarm_001",
    "alarm_level": "紧急告警",
    "alarm_status": "未确认",
    "env_temperature": "18",
    "env_humidity": "60",
    "light_intensity": "200",
    "device_status": "online",
    "server_time": "2024-01-01T12:00:00",
    "timestamp": 1704110400,
}


def test_ai_analyze_missing_eventData_returns_422(client):
    res = client.post("/api/ai-analyze", json={"userMessage": "hi"})
    assert res.status_code == 422


def test_ai_analyze_missing_userMessage_uses_default(client, main_module, monkeypatch):
    fake_message = MagicMock(content="default-msg-ok")
    fake_choice = MagicMock(message=fake_message)
    fake_create = AsyncMock(return_value=MagicMock(choices=[fake_choice]))
    monkeypatch.setattr(
        main_module.domain_ai.ai_analyzer._client, "chat",
        MagicMock(completions=MagicMock(create=fake_create)),
    )
    res = client.post("/api/ai-analyze", json={"eventData": VALID_EVENT})
    assert res.status_code == 200
    assert res.json()["result"] == "default-msg-ok"


def test_ai_analyze_happy_path_returns_result(client, main_module, monkeypatch):
    fake_message = MagicMock(content="分析结果：建议立即处置")
    fake_choice = MagicMock(message=fake_message)
    fake_create = AsyncMock(return_value=MagicMock(choices=[fake_choice]))
    monkeypatch.setattr(
        main_module.domain_ai.ai_analyzer._client, "chat",
        MagicMock(completions=MagicMock(create=fake_create)),
    )
    res = client.post(
        "/api/ai-analyze",
        json={"eventData": VALID_EVENT, "userMessage": "评估风险"},
    )
    assert res.status_code == 200
    assert res.json() == {"result": "分析结果：建议立即处置"}


def test_ai_analyze_openai_failure_returns_500_generic(client, main_module, monkeypatch):
    fake_create = AsyncMock(side_effect=RuntimeError("dashscope 500"))
    monkeypatch.setattr(
        main_module.domain_ai.ai_analyzer._client, "chat",
        MagicMock(completions=MagicMock(create=fake_create)),
    )
    res = client.post(
        "/api/ai-analyze",
        json={"eventData": VALID_EVENT, "userMessage": "评估"},
    )
    assert res.status_code == 500
    body = res.json()
    assert "堆栈" not in body["error"]
    assert "dashscope" not in body["error"]
    assert "traceback" not in body["error"]
    assert "error" in body
    assert main_module.metrics["ai_errors_total"] == 1
