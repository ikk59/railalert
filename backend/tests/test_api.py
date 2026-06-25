"""Unit tests for basic GET API routes."""


def test_root_returns_200(client):
    res = client.get("/")
    assert res.status_code == 200
    body = res.json()
    assert "message" in body
    assert "status" in body


def test_api_events_recent_empty_returns_list(client):
    res = client.get("/api/events/recent")
    assert res.status_code == 200
    assert res.json() == []


def test_latest_empty_returns_null(client):
    res = client.get("/latest")
    assert res.status_code == 200
    assert res.json() is None


def test_history_empty_returns_list(client):
    res = client.get("/history")
    assert res.status_code == 200
    assert res.json() == []
