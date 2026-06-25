"""Unit tests for backend/db.py — SQLite persistence layer."""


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
