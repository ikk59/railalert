"""Demo Mode — 模拟数据生成器.

当环境变量 DEMO_MODE=true 时，后端启动后自动以固定间隔生成模拟检测事件，
通过 SSE 推送至前端，无需真实 MQTT Broker 或边缘设备。

数据格式与真实 MQTT 数据完全一致（DetectionData 20 字段）。
"""
import asyncio
import json
import logging
import random
import time
from typing import Any, Dict

logger = logging.getLogger(__name__)

DEVICES = [
    {"device_id": "DEV-001", "device_name": "高清网络球机-01", "install_position": "K100+200", "rail_section": "上行线"},
    {"device_id": "DEV-002", "device_name": "红外热成像仪-02", "install_position": "K100+500", "rail_section": "下行线"},
    {"device_id": "DEV-003", "device_name": "激光异物检测仪-03", "install_position": "K101+100", "rail_section": "上行线"},
    {"device_id": "DEV-004", "device_name": "AI边缘分析盒-04", "install_position": "K101+800", "rail_section": "下行线"},
    {"device_id": "DEV-005", "device_name": "双目立体相机-05", "install_position": "K102+300", "rail_section": "上行线"},
    {"device_id": "DEV-006", "device_name": "毫米波雷达-06", "install_position": "K102+700", "rail_section": "下行线"},
    {"device_id": "DEV-007", "device_name": "智能监控终端-07", "install_position": "K103+100", "rail_section": "上行线"},
    {"device_id": "DEV-008", "device_name": "轨道状态监测仪-08", "install_position": "K103+600", "rail_section": "下行线"},
    {"device_id": "DEV-009", "device_name": "周界防范探测器-09", "install_position": "K104+200", "rail_section": "上行线"},
    {"device_id": "DEV-010", "device_name": "视频分析一体机-10", "install_position": "K104+500", "rail_section": "下行线"},
]

FOREIGN_BODY_TYPES = ["金属碎片", "岩石", "塑料袋", "树枝", "动物", "其他"]
FOREIGN_BODY_SIZES = ["大型", "中型", "小型"]
FOREIGN_BODY_POSITIONS = ["左侧", "中心", "右侧"]
ALARM_LEVELS = ["紧急告警", "重要告警", "一般告警"]
ALARM_LEVEL_WEIGHTS = [0.1, 0.3, 0.6]
# 置信度区间与 AgentEngine 规则阈值（<0.3 忽略 / 一般告警 >0.9 确认）对齐，
# 保证 Demo 模式下规则引擎真实分流 ~20% 告警，"规则优先 → AI 兜底"可演示。
CONFIDENCE_RANGES = {
    "紧急告警": (0.78, 0.99),
    "重要告警": (0.40, 0.92),
    "一般告警": (0.05, 0.97),
}
ALGORITHM_VERSIONS = ["v2.1.0", "v2.1.1", "v2.2.0"]


class _MockMessage:
    """模拟 MQTT Message 对象，仅包含 payload 属性。"""

    def __init__(self, payload: bytes):
        self.payload = payload


def generate_event(alarm_id_counter: list) -> Dict[str, Any]:
    """生成一条模拟检测事件（与真实 MQTT 数据格式一致）。"""
    dev = random.choice(DEVICES)
    level = random.choices(ALARM_LEVELS, weights=ALARM_LEVEL_WEIGHTS, k=1)[0]
    conf_min, conf_max = CONFIDENCE_RANGES[level]
    confidence = round(random.uniform(conf_min, conf_max), 3)

    alarm_id_counter[0] += 1
    now = time.time()

    return {
        "device_id": dev["device_id"],
        "device_name": dev["device_name"],
        "install_position": dev["install_position"],
        "rail_section": dev["rail_section"],
        "detect_event": "异物入侵",
        "foreign_body_type": random.choice(FOREIGN_BODY_TYPES),
        "foreign_body_size": random.choice(FOREIGN_BODY_SIZES),
        "foreign_body_position": random.choice(FOREIGN_BODY_POSITIONS),
        "confidence": confidence,
        "algorithm_version": random.choice(ALGORITHM_VERSIONS),
        "alarm_id": f"ALM-{alarm_id_counter[0]:06d}",
        "alarm_level": level,
        "alarm_status": "未确认",
        "env_temperature": str(round(random.uniform(15, 38), 1)),
        "env_humidity": str(round(random.uniform(30, 90), 1)),
        "light_intensity": str(round(random.uniform(200, 1200), 0)),
        "device_status": "online",
        "server_time": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(now)),
        "timestamp": int(now),
    }


async def run_demo_mode(
    on_message_callback,
    interval_seconds: float = 4.0,
):
    """持续生成模拟事件并通过回调送入处理管线。

    回调签名与 paho-mqtt 的 on_message 一致：(client, userdata, msg)，
    其中 msg.payload 为 JSON bytes。
    """
    import db

    alarm_id_counter = [db.get_max_alarm_id_number()]
    logger.info(
        "Demo Mode 启动：每 %.1f 秒生成一条模拟事件，alarm_id 从 %d 续编",
        interval_seconds, alarm_id_counter[0],
    )

    now = time.time()
    for i in range(15):
        hist_event = generate_event(alarm_id_counter)
        backdate_hours = random.uniform(1, 72)
        hist_event["timestamp"] = int(now - backdate_hours * 3600)
        hist_event["server_time"] = time.strftime(
            "%Y-%m-%d %H:%M:%S",
            time.localtime(hist_event["timestamp"]),
        )
        hist_payload = json.dumps(hist_event).encode("utf-8")
        on_message_callback(None, None, _MockMessage(hist_payload))
    logger.info("Demo Mode 历史回填完成：15 条回溯事件（0-72h）")

    try:
        while True:
            event = generate_event(alarm_id_counter)
            payload = json.dumps(event).encode("utf-8")
            msg = _MockMessage(payload)

            logger.info(
                "[Demo] alarm_id=%s level=%s confidence=%.3f device=%s",
                event["alarm_id"], event["alarm_level"], event["confidence"], event["device_id"],
            )
            on_message_callback(None, None, msg)

            await asyncio.sleep(interval_seconds)
    except asyncio.CancelledError:
        logger.info("Demo Mode 已停止")
