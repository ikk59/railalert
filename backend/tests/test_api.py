"""Unit tests for basic GET API routes."""
import time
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


# ---------- Knowledge CRUD ----------

def test_knowledge_create_returns_201_with_generated_id(client):
    res = client.post("/api/knowledge", json={
        "category": "devices",
        "item": {"title": "测试摄像头", "location": "K1+000", "model": "TC-100"},
    })
    assert res.status_code == 201
    body = res.json()
    assert body["id"].startswith("DEV-")
    assert body["title"] == "测试摄像头"
    assert body["description"] == ""
    assert body["tags"] == []


def test_knowledge_create_invalid_category_returns_422(client):
    res = client.post("/api/knowledge", json={
        "category": "unknown",
        "item": {"title": "x"},
    })
    assert res.status_code == 422


def test_knowledge_create_missing_title_returns_422(client):
    res = client.post("/api/knowledge", json={
        "category": "devices",
        "item": {"location": "K1+000"},
    })
    assert res.status_code == 422


def test_knowledge_update_existing_item(client):
    created = client.post("/api/knowledge", json={
        "category": "cases",
        "item": {"title": "原始标题", "foreign_body": "落石"},
    }).json()
    res = client.put(f"/api/knowledge/{created['id']}", json={
        "category": "cases",
        "item": {"title": "更新标题", "foreign_body": "金属碎片", "description": "新描述"},
    })
    assert res.status_code == 200
    body = res.json()
    assert body["id"] == created["id"]
    assert body["title"] == "更新标题"
    assert body["description"] == "新描述"


def test_knowledge_update_not_found_returns_404(client):
    res = client.put("/api/knowledge/DEV-NOT-EXIST", json={
        "category": "devices",
        "item": {"title": "x"},
    })
    assert res.status_code == 404


def test_knowledge_delete_removes_item(client):
    created = client.post("/api/knowledge", json={
        "category": "regulations",
        "item": {"title": "待删除规程", "doc_type": "标准"},
    }).json()
    res = client.delete(f"/api/knowledge/{created['id']}")
    assert res.status_code == 204
    assert client.put(f"/api/knowledge/{created['id']}", json={
        "category": "regulations", "item": {"title": "x"},
    }).status_code == 404


def test_knowledge_delete_not_found_returns_404(client):
    res = client.delete("/api/knowledge/CASE-NOT-EXIST")
    assert res.status_code == 404


# ---------- Knowledge document upload ----------

def test_knowledge_upload_txt_creates_item(client):
    content = "轨旁摄像头巡检规程\n一、每日检查镜头清洁度。\n二、每周校准角度。".encode("utf-8")
    res = client.post(
        "/api/knowledge/upload",
        files={"file": ("巡检规程.txt", content, "text/plain")},
        data={"category": "regulations", "title": "摄像头巡检规程"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["id"].startswith("REG-")
    assert body["title"] == "摄像头巡检规程"
    assert "镜头清洁度" in body["description"]
    assert body["source_file"] == "巡检规程.txt"


def test_knowledge_upload_default_title_from_filename(client):
    res = client.post(
        "/api/knowledge/upload",
        files={"file": ("notes.md", "# 标题\n内容".encode("utf-8"), "text/markdown")},
        data={"category": "regulations"},
    )
    assert res.status_code == 201
    assert res.json()["title"] == "notes"


def test_knowledge_upload_unsupported_format_returns_422(client):
    res = client.post(
        "/api/knowledge/upload",
        files={"file": ("data.csv", "a,b".encode("utf-8"), "text/csv")},
        data={"category": "regulations"},
    )
    assert res.status_code == 422


def test_knowledge_upload_empty_file_returns_422(client):
    res = client.post(
        "/api/knowledge/upload",
        files={"file": ("empty.txt", b"   ", "text/plain")},
        data={"category": "regulations"},
    )
    assert res.status_code == 422


def test_knowledge_upload_invalid_category_returns_422(client):
    res = client.post(
        "/api/knowledge/upload",
        files={"file": ("doc.txt", "内容".encode("utf-8"), "text/plain")},
        data={"category": "unknown"},
    )
    assert res.status_code == 422


def _recent_detection(alarm_id, rail_section="测试线", level="紧急告警", device="DEV-T1"):
    det = _sample_detection(alarm_id)
    det["rail_section"] = rail_section
    det["alarm_level"] = level
    det["device_id"] = device
    det["device_status"] = "online"
    det["timestamp"] = int(time.time())
    return det


def test_inspection_scheduling_empty_returns_structure(client):
    res = client.get("/api/inspections/scheduling")
    assert res.status_code == 200
    body = res.json()
    assert "kpis" in body and "recommendations" in body
    for key in ("online_devices", "agent_monitoring", "today_anomalies", "pending_inspections"):
        assert key in body["kpis"]
    assert isinstance(body["recommendations"], list)


def test_inspection_scheduling_with_data(client, db_module):
    for i in range(3):
        db_module.save_data(_recent_detection(f"ALM-S{i:03d}"))

    res = client.get("/api/inspections/scheduling")
    assert res.status_code == 200
    body = res.json()

    kpis = body["kpis"]
    assert kpis["online_devices"] == 1
    assert kpis["agent_monitoring"] == 1
    assert kpis["today_anomalies"] == 3

    recs = body["recommendations"]
    assert len(recs) == 1
    rec = recs[0]
    assert rec["rail_section"] == "测试线"
    assert rec["alert_count"] == 3
    assert rec["level_breakdown"]["紧急告警"] == 3
    assert rec["coverage"] == "none"
    assert rec["urgency"] == "high"
    assert rec["suggested_action"] == "建议优先安排巡检"


# ---------- Knowledge stats (B1 regression) ----------

def test_knowledge_stats_returns_200_with_all_fields(client):
    res = client.get("/api/knowledge/stats")
    assert res.status_code == 200
    body = res.json()
    for key in ("total", "total_references", "covered_categories", "total_categories", "today_agent_refs"):
        assert key in body, f"missing field: {key}"
    assert body["total"] > 0
    assert body["total_categories"] == 4


# ---------- Agent Registry API ----------

def test_api_agents_returns_4_agents(client):
    res = client.get("/api/agents")
    assert res.status_code == 200
    body = res.json()
    assert "agents" in body
    agents = body["agents"]
    assert len(agents) == 4
    for agent in agents:
        for key in ("id", "name", "color", "description", "uses_llm"):
            assert key in agent, f"missing field: {key}"
    agent_ids = [a["id"] for a in agents]
    assert agent_ids == ["perception", "knowledge", "risk", "decision"]


def test_api_agent_stats_includes_by_agent(client):
    res = client.get("/api/agent/stats")
    assert res.status_code == 200
    body = res.json()
    assert "by_agent" in body
    assert isinstance(body["by_agent"], dict)


# ---------- Dispatch write endpoints ----------

def test_dispatch_create_task_returns_201(client):
    res = client.post("/api/dispatch/tasks", json={
        "lineType": "上行线",
        "assigneeName": "无人机-01",
        "roleType": "DRONE",
        "mileageRange": "K100~K110",
        "priority": "高",
    })
    assert res.status_code == 201
    body = res.json()
    assert body["line_direction"] == "Upbound"
    assert body["subject_type"] == "Drone"
    assert body["status"] == "Waiting"
    assert body["origin"] == "K100"
    assert body["destination"] == "K110"
    tasks = client.get("/api/dispatch/tasks").json()
    assert any(t["id"] == body["id"] for t in tasks)


def test_dispatch_create_task_missing_field_returns_422(client):
    res = client.post("/api/dispatch/tasks", json={"lineType": "上行线"})
    assert res.status_code == 422


def test_dispatch_toggle_equipment_cycles_status(client):
    res = client.put("/api/dispatch/equipment/EQ-01")
    assert res.status_code == 200
    assert res.json()["status"] == "Scanning"
    res2 = client.put("/api/dispatch/equipment/EQ-01")
    assert res2.status_code == 200
    assert res2.json()["status"] == "Assigned"


def test_dispatch_toggle_equipment_not_found_returns_404(client):
    res = client.put("/api/dispatch/equipment/EQ-NONE")
    assert res.status_code == 404


def test_dispatch_update_schedule_item(client):
    created = client.post("/api/dispatch/tasks", json={
        "lineType": "上行线",
        "assigneeName": "李工",
        "roleType": "WORKER",
        "mileageRange": "K100~K110",
    }).json()
    sched_id = f"sched-{created['related_inspection_id']}"
    res = client.put(f"/api/dispatch/schedule/{sched_id}", json={
        "start_time": "09:30",
        "end_time": "11:00",
    })
    assert res.status_code == 200
    body = res.json()
    assert body["start_time"] == "09:30"
    assert body["end_time"] == "11:00"


def test_dispatch_update_schedule_not_found_returns_404(client):
    res = client.put("/api/dispatch/schedule/sched-INSP-NONE", json={
        "start_time": "09:00",
        "end_time": "10:00",
    })
    assert res.status_code == 404


def test_dispatch_replan_schedule_returns_list(client):
    client.post("/api/dispatch/tasks", json={
        "lineType": "下行线",
        "assigneeName": "无人机-01",
        "roleType": "DRONE",
        "mileageRange": "K50~K60",
    })
    res = client.post("/api/dispatch/schedule/replan")
    assert res.status_code == 200
    assert isinstance(res.json(), list)


def test_dispatch_apply_suggestion_returns_201(client):
    res = client.post("/api/dispatch/suggestions/apply", json={
        "rail_section": "上行线",
        "suggested_action": "建议优先安排巡检",
        "priority": "高",
    })
    assert res.status_code == 201
    body = res.json()
    assert body["line_direction"] == "Upbound"
    assert body["subject_type"] == "Drone"
    assert body["status"] == "Waiting"
