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
