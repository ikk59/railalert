"""Unit tests for /health endpoint."""


def test_health_returns_all_required_fields(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "healthy"
    assert "version" in body
    assert "uptime_seconds" in body
    assert "data_count" in body
    assert "sse_clients" in body
    assert "counters" in body
    assert isinstance(body["counters"], dict)


def test_health_data_count_reflects_db(client, db_module):
    assert client.get("/health").json()["data_count"] == 0
    db_module.save_data({"alarm_id": "h1"})
    db_module.save_data({"alarm_id": "h2"})
    db_module.save_data({"alarm_id": "h3"})
    assert client.get("/health").json()["data_count"] == 3


def test_health_counters_initialized_to_zero(client):
    body = client.get("/health").json()
    counters = body["counters"]
    for key in ("mqtt_msgs_total", "ai_calls_total", "ai_errors_total", "sse_connections_total"):
        assert key in counters
        assert counters[key] == 0


def test_health_includes_mqtt_connected_field(client):
    body = client.get("/health").json()
    assert "mqtt_connected" in body
    assert isinstance(body["mqtt_connected"], bool)
