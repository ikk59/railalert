"""Unit tests for basic GET API routes."""
import uuid


def _sample_detection(alarm_id="ALM-TEST-001"):
    return {
        "alarm_id": alarm_id,
        "alarm_status": "未确认",
        "alarm_level": "紧急告警",
        "device_id": "DEV-001",
        "device_name": "鲁班猫-001",
        "install_position": "K12+500",
        "rail_section": "京沪上行",
        "detect_event": "异物入侵",
        "foreign_body_type": "落石",
        "foreign_body_size": "中",
        "foreign_body_position": "左轨",
        "confidence": 0.95,
        "algorithm_version": "v1.2",
        "env_temperature": "25",
        "env_humidity": "60",
        "light_intensity": "8000",
        "device_status": "online",
        "server_time": "2026-06-25T10:00:00",
        "timestamp": 1719000000,
    }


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


def test_alert_acknowledge_updates_status(client, db_module):
    alarm_id = f"ALM-{uuid.uuid4().hex[:8]}"
    db_module.save_data(_sample_detection(alarm_id))
    res = client.put(f"/api/alerts/{alarm_id}/status", json={"status": "已确认"})
    assert res.status_code == 200
    body = res.json()
    assert body["alarm_id"] == alarm_id
    assert body["alarm_status"] == "已确认"
    # Read-time merge must persist on subsequent reads.
    events = client.get("/api/events/recent").json()
    assert events[0]["alarm_status"] == "已确认"


def test_alert_unacknowledge_returns_to_original(client, db_module):
    alarm_id = f"ALM-{uuid.uuid4().hex[:8]}"
    db_module.save_data(_sample_detection(alarm_id))
    client.put(f"/api/alerts/{alarm_id}/status", json={"status": "已确认"})
    res = client.put(f"/api/alerts/{alarm_id}/status", json={"status": "未确认"})
    assert res.status_code == 200
    assert res.json()["alarm_status"] == "未确认"


def test_alert_acknowledge_unknown_id_returns_404(client):
    res = client.put("/api/alerts/ALM-NOT-EXIST/status", json={"status": "已确认"})
    assert res.status_code == 404


def test_alert_acknowledge_invalid_status_returns_422(client, db_module):
    alarm_id = f"ALM-{uuid.uuid4().hex[:8]}"
    db_module.save_data(_sample_detection(alarm_id))
    res = client.put(f"/api/alerts/{alarm_id}/status", json={"status": "已解决"})
    assert res.status_code == 422


def test_api_analytics_empty_returns_structure(client):
    res = client.get("/api/analytics")
    assert res.status_code == 200
    body = res.json()
    assert "trend" in body
    assert "distribution" in body
    assert "levelStats" in body
    assert "summary" in body
    assert isinstance(body["trend"], list)
    assert isinstance(body["distribution"], list)
    assert isinstance(body["levelStats"], list)
    assert "totalAlerts" in body["summary"]


def test_api_analytics_with_data(client, db_module):
    db_module.save_data(_sample_detection("ALM-001"))
    db_module.save_data({**_sample_detection("ALM-002"), "alarm_level": "重要告警", "foreign_body_type": "金属碎片"})
    res = client.get("/api/analytics")
    assert res.status_code == 200
    body = res.json()
    assert body["summary"]["totalAlerts"] == 2
    assert len(body["distribution"]) >= 1
    assert len(body["levelStats"]) >= 1
