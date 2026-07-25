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
    monkeypatch.setattr(main_module.detection_repo, "get_all", boom)
    res = client.get("/api/events/recent", headers={"X-Request-ID": "trace-abc"})
    assert res.status_code == 500
    body = res.json()
    assert "error" in body
    assert body["request_id"] == "trace-abc"
    assert "堆栈" not in body["error"]
    assert res.headers["X-Request-ID"] == "trace-abc"


def test_chat_rate_limit_returns_429_after_threshold(client):
    """Chat message endpoint is limited to 30/minute; the 31st call returns 429.

    Requests target a nonexistent conversation (fast 404s) — slowapi counts
    every call regardless of the handler's response status.
    """
    url = "/api/chat/conversations/nonexistent-conv/messages"
    for i in range(30):
        r = client.post(url, json={"content": "x"})
        assert r.status_code == 404, f"call {i+1}: unexpected {r.status_code}"
    r31 = client.post(url, json={"content": "x"})
    assert r31.status_code == 429
