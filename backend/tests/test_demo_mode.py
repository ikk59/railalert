"""Unit tests for Demo Mode event generator."""
from domain.demo_mode import generate_event, CONFIDENCE_RANGES

REQUIRED_FIELDS = [
    "device_id", "device_name", "install_position", "rail_section",
    "detect_event", "foreign_body_type", "foreign_body_size",
    "foreign_body_position", "confidence", "algorithm_version",
    "alarm_id", "alarm_level", "alarm_status",
    "env_temperature", "env_humidity", "light_intensity",
    "device_status", "server_time", "timestamp",
]


class TestGenerateEvent:
    def test_event_has_all_required_fields(self):
        counter = [0]
        event = generate_event(counter)
        for field in REQUIRED_FIELDS:
            assert field in event, f"missing field: {field}"

    def test_alarm_id_increments(self):
        counter = [0]
        e1 = generate_event(counter)
        e2 = generate_event(counter)
        assert e1["alarm_id"] == "ALM-000001"
        assert e2["alarm_id"] == "ALM-000002"

    def test_confidence_within_range_for_level(self):
        counter = [0]
        for _ in range(200):
            event = generate_event(counter)
            level = event["alarm_level"]
            conf = event["confidence"]
            lo, hi = CONFIDENCE_RANGES[level]
            assert lo <= conf <= hi, f"{level} confidence {conf} out of [{lo}, {hi}]"

    def test_alarm_level_distribution(self):
        counter = [0]
        levels = set()
        for _ in range(500):
            event = generate_event(counter)
            levels.add(event["alarm_level"])
        assert levels == {"紧急告警", "重要告警", "一般告警"}

    def test_device_fields_present(self):
        counter = [0]
        event = generate_event(counter)
        assert event["device_id"].startswith("DEV-")
        assert len(event["device_name"]) > 0
        assert event["install_position"].startswith("K")
        assert event["device_status"] == "online"

    def test_environment_fields_are_numeric_strings(self):
        counter = [0]
        for _ in range(20):
            event = generate_event(counter)
            float(event["env_temperature"])
            float(event["env_humidity"])
            float(event["light_intensity"])
