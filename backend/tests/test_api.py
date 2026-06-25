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


def test_api_inspections_returns_list(client):
    res = client.get("/api/inspections")
    assert res.status_code == 200
    body = res.json()
    assert isinstance(body, list)
    assert len(body) > 0
    assert body[0]["id"].startswith("INSP-")


def test_api_knowledge_returns_collection(client):
    res = client.get("/api/knowledge")
    assert res.status_code == 200
    body = res.json()
    for key in ("devices", "repairs", "regulations", "cases"):
        assert key in body
        assert isinstance(body[key], list)
        assert len(body[key]) > 0
