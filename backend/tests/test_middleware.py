"""Unit tests for middleware: request_id, access_log, exception handler, rate limit."""


def test_request_id_auto_generated_when_not_provided(client):
    res = client.get("/")
    assert "X-Request-ID" in res.headers
    assert len(res.headers["X-Request-ID"]) > 0


def test_request_id_passthrough_when_provided(client):
    res = client.get("/", headers={"X-Request-ID": "my-custom-id-123"})
    assert res.headers["X-Request-ID"] == "my-custom-id-123"


def test_access_log_emits_expected_fields(client, caplog):
    import logging
    with caplog.at_level(logging.INFO, logger="main"):
        client.get("/api/events/recent")
    msgs = [r.message for r in caplog.records]
    access_logs = [m for m in msgs if m.startswith("访问日志")]
    assert len(access_logs) >= 1
    log = access_logs[0]
    assert "method=GET" in log
    assert "path=/api/events/recent" in log
    assert "status=" in log
    assert "duration_ms=" in log


def test_unhandled_exception_returns_500_with_request_id(client, monkeypatch, main_module):
    def boom(*args, **kwargs):
        raise RuntimeError("intentional test failure")
    monkeypatch.setattr(main_module.detection_repo, "get_latest", boom)
    res = client.get("/latest", headers={"X-Request-ID": "trace-abc"})
    assert res.status_code == 500
    body = res.json()
    assert "error" in body
    assert body["request_id"] == "trace-abc"
    assert "堆栈" not in body["error"]
    assert res.headers["X-Request-ID"] == "trace-abc"


def test_ai_rate_limit_returns_429_on_sixth_call(client, main_module, monkeypatch):
    """limiter is 5/minute; the 6th call should return 429."""
    from unittest.mock import AsyncMock, MagicMock
    fake_message = MagicMock(content="ok")
    fake_choice = MagicMock(message=fake_message)
    fake_completion = MagicMock(choices=[fake_choice])
    fake_create = AsyncMock(return_value=fake_completion)
    monkeypatch.setattr(main_module.domain_ai.ai_analyzer._client, "chat", MagicMock(completions=MagicMock(create=fake_create)))
    payload = {
        "eventData": {
            "device_id": "d", "device_name": "n", "install_position": "p",
            "rail_section": "r", "detect_event": "e", "foreign_body_type": "t",
            "foreign_body_size": "s", "foreign_body_position": "p",
            "confidence": 0.9, "algorithm_version": "1",
            "alarm_id": "a", "alarm_level": "一般告警", "alarm_status": "未确认",
            "env_temperature": "20", "env_humidity": "50", "light_intensity": "100",
            "device_status": "online", "server_time": "2024-01-01T00:00:00",
            "timestamp": 1700000000,
        },
        "userMessage": "test",
    }
    for i in range(5):
        r = client.post("/api/ai-analyze", json=payload)
        assert r.status_code == 200, f"call {i+1} failed: {r.status_code} {r.text}"
    r6 = client.post("/api/ai-analyze", json=payload)
    assert r6.status_code == 429
