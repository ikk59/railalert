"""Unit tests for backend/db.py — SQLite persistence layer."""
from datetime import datetime


def test_save_and_get_latest(db_module):
    data = {"alarm_id": "test_001", "device_id": "rail_cam_01", "confidence": 0.95}
    db_module.save_data(data)
    latest = db_module.get_latest_data()
    assert latest is not None
    assert latest["alarm_id"] == "test_001"
    assert latest["device_id"] == "rail_cam_01"
    assert latest["confidence"] == 0.95


def test_get_all_data_returns_insertion_order(db_module):
    db_module.save_data({"alarm_id": "a", "n": 1})
    db_module.save_data({"alarm_id": "b", "n": 2})
    db_module.save_data({"alarm_id": "c", "n": 3})
    all_data = db_module.get_all_data()
    assert [d["alarm_id"] for d in all_data] == ["a", "b", "c"]


def test_empty_db_returns_none_and_empty_list(db_module):
    assert db_module.get_latest_data() is None
    assert db_module.get_all_data() == []


def test_save_data_preserves_unicode_and_special_chars(db_module):
    data = {
        "alarm_id": "unicode_test",
        "device_name": "鲁班猫-01",
        "description": "包含特殊字符: \"引号\"、'单引号'、\\n换行",
        "nested": {"key": "值"},
    }
    db_module.save_data(data)
    latest = db_module.get_latest_data()
    assert latest["device_name"] == "鲁班猫-01"
    assert "引号" in latest["description"]
    assert latest["nested"]["key"] == "值"


# ---------- B2 regression: override preserves agent data ----------

def test_set_alert_override_preserves_agent_columns(db_module):
    alarm_id = "ALM-OVERRIDE-001"

    db_module.set_agent_suggestion(
        alarm_id=alarm_id,
        action="confirm",
        confidence=0.85,
        reasoning="AI analysis result",
        source="ai",
    )

    db_module.set_alert_override(alarm_id, "已驳回")

    row = db_module.get_alert_override_with_agent(alarm_id)
    assert row is not None
    assert row["status"] == "已驳回"
    assert row["agent_action"] == "confirm"
    assert row["agent_reasoning"] == "AI analysis result"
    assert row["agent_confidence"] == 0.85


def test_set_alert_override_upsert_not_replace(db_module):
    alarm_id = "ALM-OVERRIDE-002"

    db_module.set_agent_suggestion(
        alarm_id=alarm_id,
        action="ignore",
        confidence=0.15,
        reasoning="low confidence",
        source="rule",
    )

    db_module.set_alert_override(alarm_id, "已驳回")
    db_module.set_alert_override(alarm_id, "已确认")

    row = db_module.get_alert_override_with_agent(alarm_id)
    assert row is not None
    assert row["status"] == "已确认"
    assert row["agent_action"] == "ignore"


# ---------- B3 regression: agent_stats correct counts ----------

def test_get_agent_stats_counts(db_module):
    today = datetime.now().strftime("%Y-%m-%d")

    for i in range(3):
        db_module.save_agent_decision({
            "id": f"dec_stat_{i}",
            "alarm_id": f"ALM-STAT-{i:03d}",
            "source": "rule" if i < 2 else "ai",
            "action": "ignore",
            "confidence": 0.1,
            "reasoning": "test",
            "created_at": f"{today}T10:00:00",
        })

    db_module.set_agent_suggestion("ALM-STAT-000", "confirm", 0.9, "good", "rule")
    db_module.set_agent_suggestion("ALM-STAT-001", "ignore", 0.1, "bad", "rule")

    db_module.set_alert_override("ALM-STAT-000", "已确认")
    db_module.update_alert_review("ALM-STAT-000", "已确认", "ok")
    db_module.set_alert_override("ALM-STAT-001", "已驳回")
    db_module.update_alert_review("ALM-STAT-001", "已驳回", "no")

    stats = db_module.get_agent_stats()
    assert stats["today_total"] == 3
    assert stats["rule_count"] == 2
    assert stats["ai_count"] == 1
    assert stats["approved"] == 1
    assert stats["overridden"] == 1


# ---------- regression: late agent analysis must not clobber human review ----------

def test_set_agent_suggestion_preserves_human_review(db_module):
    alarm_id = "ALM-REVIEW-001"

    db_module.set_agent_suggestion(alarm_id, "escalate", 0.4, "needs human", "ai")
    db_module.update_alert_review(alarm_id, "已确认", "confirmed by dispatcher")

    db_module.set_agent_suggestion(alarm_id, "confirm", 0.8, "late analysis", "ai")

    row = db_module.get_alert_override_with_agent(alarm_id)
    assert row is not None
    assert row["decided_by"] == "human"
    assert row["status"] == "已确认"
    assert row["notes"] == "confirmed by dispatcher"
    assert row["resolved_at"] is not None
    assert row["agent_action"] == "confirm"
    assert row["agent_reasoning"] == "late analysis"


def test_stats_pending_counts_only_escalate(db_module):
    db_module.set_agent_suggestion("ALM-PEND-001", "escalate", 0.4, "uncertain", "ai")
    db_module.set_agent_suggestion("ALM-PEND-002", "confirm", 0.9, "clear", "rule")
    db_module.set_agent_suggestion("ALM-PEND-003", "ignore", 0.1, "noise", "rule")

    stats = db_module.get_agent_stats()
    assert stats["pending_review"] == 1


def test_compute_review_status_semantics(db_module):
    from storage.repository import DetectionRepository

    repo = DetectionRepository()
    assert repo._compute_review_status({"decided_by": "agent", "agent_action": "escalate"}) == "pending_review"
    assert repo._compute_review_status({"decided_by": "agent", "agent_action": "confirm"}) is None
    assert repo._compute_review_status({"decided_by": "agent", "agent_action": "ignore"}) is None
    assert repo._compute_review_status({"decided_by": "human", "status": "已确认"}) == "approved"
    assert repo._compute_review_status({"decided_by": "human", "status": "已驳回"}) == "overridden"
    assert repo._compute_review_status({"decided_by": "human", "status": "已忽略"}) == "dismissed"


def test_get_inspection_by_id(db_module):
    db_module.save_inspection({
        "id": "INSP-X",
        "title": "测试巡检任务",
        "rail_section": "测试区段",
        "area": "K000",
        "status": "待执行",
        "priority": "高",
    })
    found = db_module.get_inspection_by_id("INSP-X")
    assert found is not None
    assert found["id"] == "INSP-X"
    assert found["title"] == "测试巡检任务"
    assert db_module.get_inspection_by_id("missing-id") is None


def test_get_alerts_summary_by_section(db_module):
    db_module.save_data({
        "alarm_id": "a1", "rail_section": "下行线", "alarm_level": "紧急告警",
        "detect_event": "异物", "timestamp": 1700000000,
    })
    db_module.save_data({
        "alarm_id": "a2", "rail_section": "下行线", "alarm_level": "一般告警",
        "detect_event": "落石", "timestamp": 1700100000,
    })
    db_module.save_data({
        "alarm_id": "a3", "rail_section": "上行线", "alarm_level": "紧急告警",
        "detect_event": "异物", "timestamp": 1700200000,
    })
    summary = db_module.get_alerts_summary_by_section("下行线")
    assert summary["rail_section"] == "下行线"
    assert summary["total"] == 2
    assert summary["by_level"]["紧急告警"] == 1
    assert summary["by_level"]["一般告警"] == 1
    assert summary["last_alert_type"] == "落石"
    empty = db_module.get_alerts_summary_by_section("不存在区段")
    assert empty["total"] == 0
