"""运行时计数器 + 数据分析聚合.

将 main.py 原本的 `_metrics` 字典抽到此处,作为模块级单例 ``metrics``。
保留 dict 风格访问 (`metrics["k"] += 1`) 以最小化调用点改造成本;
额外提供 ``snapshot()`` / ``reset()`` 便于 /health 输出与测试清理。
``compute_analytics()`` 为 Tool Calling 提供趋势数据聚合。
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List


class Metrics(dict):
    """计数器 dict 子类，提供 snapshot() 与 reset()."""

    def __init__(self) -> None:
        super().__init__(
            mqtt_msgs_total=0,
            sse_connections_total=0,
            alert_status_updates_total=0,
            agent_decisions_total=0,
        )

    def snapshot(self) -> Dict[str, int]:
        return dict(self)

    def reset(self) -> None:
        for k in self:
            self[k] = 0


metrics = Metrics()


def compute_analytics(
    events: List[Dict[str, Any]],
    period: str = "7d",
    metric: str = "total",
) -> Dict[str, Any]:
    """聚合检测事件，返回趋势 / 分布 / 统计摘要。"""
    # 按 4 小时桶聚合趋势
    trend_map: Dict[str, Dict[str, int]] = defaultdict(
        lambda: {"total": 0, "紧急告警": 0, "重要告警": 0, "一般告警": 0}
    )
    type_counts: Dict[str, int] = defaultdict(int)
    level_counts: Dict[str, int] = defaultdict(int)
    device_counts: Dict[str, int] = defaultdict(int)

    total_count = 0
    for e in events:
        total_count += 1
        ts = e.get("timestamp", 0) or 0
        dt = datetime.fromtimestamp(ts)
        bucket_hour = (dt.hour // 4) * 4
        key = f"{dt.strftime('%m-%d')} {bucket_hour:02d}:00"
        trend_map[key]["total"] += 1
        level = e.get("alarm_level", "")
        if level in trend_map[key]:
            trend_map[key][level] += 1

        fb_type = e.get("foreign_body_type", "其他") or "其他"
        type_counts[fb_type] += 1

        level_counts[level] += 1

        did = e.get("device_id", "unknown")
        device_counts[did] += 1

    hours = len(trend_map) or 1
    avg_per_hour = round(total_count / hours, 1)
    peak_hour = max(trend_map.items(), key=lambda x: x[1]["total"])[0] if trend_map else "N/A"

    trend = [{"time": k, **v} for k, v in sorted(trend_map.items())][-12:]
    distribution = [
        {"type": k, "count": v}
        for k, v in sorted(type_counts.items(), key=lambda x: -x[1])
    ]
    level_stats = [
        {"level": k, "count": v}
        for k, v in sorted(level_counts.items(), key=lambda x: -x[1])
    ]
    device_stats = [
        {"device_id": k, "count": v}
        for k, v in sorted(device_counts.items(), key=lambda x: -x[1])
    ]

    result: Dict[str, Any] = {
        "period": period,
        "total": total_count,
        "avgPerHour": avg_per_hour,
        "peakHour": peak_hour,
        "trend": trend,
    }

    if metric == "total" or metric == "by_level":
        result["levelStats"] = level_stats
    if metric == "total" or metric == "by_type":
        result["distribution"] = distribution
    if metric == "total" or metric == "by_device":
        result["deviceStats"] = device_stats

    return result


def compute_dashboard_analytics(events: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Aggregate detection events for the dashboard charts (/api/analytics).

    Trend uses 4-hour buckets (last 12). Data is returned as-is — no synthetic
    backfill; the frontend renders whatever history actually exists.
    """
    from datetime import date

    today_str = date.today().isoformat()

    # Trend data: aggregate by 4-hour buckets
    trend_map: Dict[str, Dict[str, int]] = defaultdict(
        lambda: {"total": 0, "紧急告警": 0, "重要告警": 0, "一般告警": 0}
    )
    for e in events:
        ts = e.get("timestamp", 0)
        dt = datetime.fromtimestamp(ts)
        bucket_hour = (dt.hour // 4) * 4
        key = f"{dt.strftime('%m-%d')} {bucket_hour:02d}:00"
        trend_map[key]["total"] += 1
        level = e.get("alarm_level", "")
        if level in trend_map[key]:
            trend_map[key][level] += 1

    trend = [{"time": k, **v} for k, v in sorted(trend_map.items())][-12:]

    # Distribution: foreign body types
    type_counts: Dict[str, int] = defaultdict(int)
    for e in events:
        fb_type = e.get("foreign_body_type", "其他") or "其他"
        type_counts[fb_type] += 1

    total_count = sum(type_counts.values()) or 1
    distribution = [
        {"type": k, "count": v, "percentage": round(v / total_count * 100, 1)}
        for k, v in sorted(type_counts.items(), key=lambda x: -x[1])
    ]

    # Level stats
    level_counts: Dict[str, int] = defaultdict(int)
    for e in events:
        level = e.get("alarm_level", "一般告警")
        level_counts[level] += 1

    level_stats = [
        {"level": k, "count": v, "percentage": round(v / total_count * 100, 1)}
        for k, v in sorted(level_counts.items(), key=lambda x: -x[1])
    ]

    # Top devices
    device_counts: Dict[str, int] = defaultdict(int)
    for e in events:
        did = e.get("device_name") or e.get("device_id", "unknown")
        device_counts[did] += 1

    top_devices = [
        {"name": k, "count": v}
        for k, v in sorted(device_counts.items(), key=lambda x: -x[1])
    ][:10]

    # Device online status (from latest events)
    device_latest = {}
    for e in events:
        did = e.get("device_id", "unknown")
        device_latest[did] = e

    total_devices = len(device_latest)
    online_devices = sum(1 for e in device_latest.values() if e.get("device_status") == "online")

    # Average confidence
    confidences = [e.get("confidence", 0) for e in events if e.get("confidence")]
    avg_confidence = round(sum(confidences) / len(confidences), 3) if confidences else 0

    # Today's counts
    today_detections = 0
    today_alerts = 0
    for e in events:
        ts = e.get("timestamp", 0)
        try:
            dt = datetime.fromtimestamp(ts)
            if dt.strftime('%Y-%m-%d') == today_str:
                today_detections += 1
                if e.get("alarm_level") in ("紧急告警", "重要告警"):
                    today_alerts += 1
        except (ValueError, OSError):
            pass

    # Summary
    hours = len(trend_map) or 1
    avg_per_hour = round(total_count / hours, 1)
    peak_hour = max(trend_map.items(), key=lambda x: x[1]["total"])[0] if trend_map else "N/A"
    top_type = distribution[0]["type"] if distribution else "N/A"
    critical_count = level_counts.get("紧急告警", 0)
    critical_rate = round(critical_count / total_count * 100, 1) if total_count > 1 else 0
    online_rate = round(online_devices / total_devices * 100, 1) if total_devices > 0 else 0

    # Environment data (last 20 events)
    environment = []
    for e in events[-20:]:
        try:
            ts = e.get("timestamp", 0)
            dt = datetime.fromtimestamp(ts)
            environment.append({
                "time": dt.strftime('%H:%M:%S'),
                "temperature": float(e.get("env_temperature", 25)),
                "humidity": float(e.get("env_humidity", 60)),
                "light": float(e.get("light_intensity", 800)),
            })
        except (ValueError, OSError, TypeError):
            pass

    return {
        "trend": trend,
        "distribution": distribution,
        "levelStats": level_stats,
        "topDevices": top_devices,
        "environment": environment,
        "summary": {
            "totalAlerts": total_count,
            "avgPerHour": avg_per_hour,
            "peakHour": peak_hour,
            "topType": top_type,
            "criticalRate": critical_rate,
            "todayDetections": today_detections or total_count,
            "todayAlerts": today_alerts or total_count,
            "onlineDevices": online_devices,
            "totalDevices": total_devices,
            "onlineRate": online_rate,
            "avgConfidence": avg_confidence,
        },
        "trends": {
            "totalAlerts": total_count,
            "todayDetections": today_detections or total_count,
            "onlineDevices": online_devices,
            "onlineRate": online_rate,
            "avgConfidence": avg_confidence,
        },
    }
