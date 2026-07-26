"""巡检智能调度规则引擎.

按 ``rail_section`` 聚合近期告警热度，比对各区段的巡检覆盖情况，
输出 Agent 调度建议（优先级 / 理由 / 建议动作）与巡检页 KPI。

纯规则实现（零 AI 成本），与 Agent "规则优先" 哲学一致；
聚合逻辑放在后端，沿用 ``/api/analytics`` 的模式。
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

LEVEL_WEIGHT = {"紧急告警": 3, "重要告警": 2, "一般告警": 1}

URGENCY_ORDER = {"high": 0, "medium": 1, "low": 2}


def _parse_dt(value: Optional[str]) -> Optional[datetime]:
    """容错解析 'YYYY-MM-DD HH:MM' / 'YYYY-MM-DD HH:MM:SS' 格式时间串。"""
    if not value:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"):
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue
    return None


def _compute_kpis(
    events: List[Dict[str, Any]],
    inspections: List[Dict[str, Any]],
    now: datetime,
) -> Dict[str, int]:
    """在线设备 / Agent 监控中 / 今日异常 / 待巡检。"""
    latest_status: Dict[str, str] = {}
    for e in events:
        did = e.get("device_id")
        if did:
            latest_status[did] = e.get("device_status", "")

    total_devices = len(latest_status)
    online_devices = sum(1 for s in latest_status.values() if s == "online")

    day_ago = now - timedelta(hours=24)
    monitored_sections = {
        e.get("rail_section")
        for e in events
        if e.get("rail_section")
        and datetime.fromtimestamp(e.get("timestamp", 0) or 0) >= day_ago
    }

    today_str = now.strftime("%Y-%m-%d")
    today_anomalies = sum(
        1
        for e in events
        if datetime.fromtimestamp(e.get("timestamp", 0) or 0).strftime("%Y-%m-%d")
        == today_str
    )

    pending_inspections = sum(1 for t in inspections if t.get("status") == "待执行")

    return {
        "online_devices": online_devices,
        "total_devices": total_devices,
        "agent_monitoring": len(monitored_sections),
        "today_anomalies": today_anomalies,
        "pending_inspections": pending_inspections,
    }


def _section_coverage(
    rail_section: str,
    inspections: List[Dict[str, Any]],
    now: datetime,
) -> Dict[str, Any]:
    """统计某区段的巡检覆盖：在途任务 / 最近完成时间 / 距上次巡检天数。"""
    related_task_id: Optional[str] = None
    last_completed: Optional[datetime] = None

    for t in inspections:
        if t.get("rail_section") != rail_section:
            continue
        if t.get("status") in ("待执行", "执行中") and related_task_id is None:
            related_task_id = t.get("id")
        if t.get("status") == "已完成":
            done_at = _parse_dt(t.get("actual_end")) or _parse_dt(t.get("planned_end"))
            if done_at and (last_completed is None or done_at > last_completed):
                last_completed = done_at

    if related_task_id:
        coverage = "covered"
    elif last_completed is None:
        coverage = "none"
    elif (now - last_completed).days > 3:
        coverage = "stale"
    else:
        coverage = "ok"

    days_since = (now - last_completed).days if last_completed else None

    return {
        "coverage": coverage,
        "days_since_inspection": days_since,
        "related_task_id": related_task_id,
    }


def _build_recommendation(
    rail_section: str,
    stats: Dict[str, Any],
    coverage_info: Dict[str, Any],
) -> Dict[str, Any]:
    """根据告警热度 + 覆盖情况生成单条调度建议。"""
    breakdown = stats["level_breakdown"]
    weighted = stats["weighted_score"]
    coverage = coverage_info["coverage"]
    days_since = coverage_info["days_since_inspection"]

    score = weighted
    if coverage in ("stale", "none"):
        score += 5
    elif coverage == "covered":
        score -= 3
    if stats["recent_urgent_24h"] >= 2:
        score += 6

    if score >= 15:
        urgency = "high"
    elif score >= 7:
        urgency = "medium"
    else:
        urgency = "low"

    reason_parts = [
        f"近7天 {stats['alert_count']} 起告警"
        f"（紧急{breakdown['紧急告警']}/重要{breakdown['重要告警']}/一般{breakdown['一般告警']}）"
    ]
    if coverage == "covered":
        reason_parts.append("已有在途巡检任务")
    elif coverage == "none":
        reason_parts.append("暂无巡检记录")
    elif coverage == "stale":
        reason_parts.append(f"最近巡检在 {days_since} 天前")
    else:
        reason_parts.append(f"最近巡检在 {days_since} 天前")

    if urgency == "high":
        suggested_action = "建议优先安排巡检"
    elif urgency == "medium":
        suggested_action = "建议近期增加巡检频次"
    else:
        suggested_action = "维持常规巡检"

    return {
        "rail_section": rail_section,
        "urgency": urgency,
        "alert_count": stats["alert_count"],
        "level_breakdown": breakdown,
        "weighted_score": weighted,
        "last_alert_at": stats["last_alert_at"],
        "coverage": coverage,
        "days_since_inspection": days_since,
        "related_task_id": coverage_info["related_task_id"],
        "reason": "，".join(reason_parts),
        "suggested_action": suggested_action,
        "agent_source": "decision_agent",
    }


def compute_scheduling(
    events: List[Dict[str, Any]],
    inspections: List[Dict[str, Any]],
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """聚合告警热度与巡检覆盖，返回 KPI + 调度建议列表。"""
    now = now or datetime.now()
    week_ago = now - timedelta(days=7)

    section_stats: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {
            "alert_count": 0,
            "level_breakdown": {"紧急告警": 0, "重要告警": 0, "一般告警": 0},
            "weighted_score": 0,
            "recent_urgent_24h": 0,
            "last_alert_ts": 0,
        }
    )

    day_ago = now - timedelta(hours=24)
    for e in events:
        section = e.get("rail_section")
        ts = e.get("timestamp", 0) or 0
        dt = datetime.fromtimestamp(ts)
        if not section or dt < week_ago:
            continue
        s = section_stats[section]
        s["alert_count"] += 1
        level = e.get("alarm_level", "")
        if level in s["level_breakdown"]:
            s["level_breakdown"][level] += 1
        s["weighted_score"] += LEVEL_WEIGHT.get(level, 0)
        if level == "紧急告警" and dt >= day_ago:
            s["recent_urgent_24h"] += 1
        if ts > s["last_alert_ts"]:
            s["last_alert_ts"] = ts

    recommendations = []
    for section, stats in section_stats.items():
        coverage_info = _section_coverage(section, inspections, now)
        last_alert_at = (
            datetime.fromtimestamp(stats["last_alert_ts"]).strftime("%Y-%m-%d %H:%M")
            if stats["last_alert_ts"]
            else None
        )
        stats["last_alert_at"] = last_alert_at
        recommendations.append(_build_recommendation(section, stats, coverage_info))

    recommendations.sort(
        key=lambda r: (URGENCY_ORDER[r["urgency"]], -r["weighted_score"])
    )

    return {
        "kpis": _compute_kpis(events, inspections, now),
        "recommendations": recommendations,
        "generated_at": now.strftime("%Y-%m-%d %H:%M:%S"),
    }
