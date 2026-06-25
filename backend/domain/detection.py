import logging
from typing import Any, Dict, List

logger = logging.getLogger(__name__)


class DetectionService:
    def process_incoming(self, raw: Dict[str, Any]) -> Dict[str, Any]:
        return raw

    def summarize_recent(self, recent: List[Dict[str, Any]]) -> Dict[str, int]:
        return {
            "紧急告警": sum(1 for e in recent if e.get("alarm_level") == "紧急告警"),
            "重要告警": sum(1 for e in recent if e.get("alarm_level") == "重要告警"),
            "一般告警": sum(1 for e in recent if e.get("alarm_level") == "一般告警"),
        }


detection_service = DetectionService()
