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
            ai_calls_total=0,
            ai_errors_total=0,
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
    if metric == "by_device":
        result["deviceStats"] = device_stats

    return result
