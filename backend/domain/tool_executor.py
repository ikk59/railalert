"""Tool executor for Tool Calling - dispatches tool calls to implementations."""
import json
import logging
from datetime import datetime
from typing import Any, Dict, List

import db

logger = logging.getLogger(__name__)


def safe_parse_args(arguments: Any) -> Dict[str, Any]:
    """Safely parse tool call arguments, always returning a dict."""
    if isinstance(arguments, dict):
        return arguments
    try:
        parsed = json.loads(arguments)
        if isinstance(parsed, dict):
            return parsed
        return {}
    except (json.JSONDecodeError, TypeError):
        return {}

TOOLS_DEFINITION = [
    {
        "type": "function",
        "function": {
            "name": "search_knowledge",
            "description": "搜索铁路知识库，获取相关规章、历史案例、设备档案",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "搜索关键词"},
                    "category": {
                        "type": "string",
                        "enum": ["devices", "repairs", "regulations", "cases"],
                        "description": "知识分类（可选）",
                    },
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_trend_data",
            "description": "查询告警趋势数据（最近7天/30天统计）",
            "parameters": {
                "type": "object",
                "properties": {
                    "period": {
                        "type": "string",
                        "enum": ["7d", "30d"],
                        "description": "查询周期",
                    },
                    "metric": {
                        "type": "string",
                        "enum": ["total", "by_level", "by_type", "by_device"],
                        "description": "统计维度",
                    },
                },
                "required": ["period"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_device_status",
            "description": "查询监测设备当前状态和最近告警",
            "parameters": {
                "type": "object",
                "properties": {
                    "device_id": {
                        "type": "string",
                        "description": "设备ID，不填则返回所有设备概览",
                    }
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_device_health",
            "description": "查询监测设备健康状态（在线率、通信时间、故障频次），不含告警处置信息",
            "parameters": {
                "type": "object",
                "properties": {
                    "device_id": {
                        "type": "string",
                        "description": "设备ID，不填则返回所有设备健康概览",
                    }
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_inspection_tasks",
            "description": "查询巡检任务列表，可按区段或状态筛选",
            "parameters": {
                "type": "object",
                "properties": {
                    "rail_section": {
                        "type": "string",
                        "description": "区段名称（可选）",
                    },
                    "status": {
                        "type": "string",
                        "enum": ["待执行", "执行中", "已完成", "已取消"],
                        "description": "任务状态（可选）",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_scheduling_recommendations",
            "description": "获取Agent智能调度建议（基于告警热度与巡检覆盖分析）",
            "parameters": {
                "type": "object",
                "properties": {},
            },
        },
    },
]


async def execute_tool(name: str, args: Dict[str, Any]) -> Dict[str, Any]:
    """Execute a tool by name with given arguments."""
    if name == "search_knowledge":
        return await _search_knowledge(args)
    elif name == "get_trend_data":
        return await _get_trend_data(args)
    elif name == "get_device_status":
        return await _get_device_status(args)
    elif name == "get_device_health":
        return await _get_device_health(args)
    elif name == "get_inspection_tasks":
        return await _get_inspection_tasks(args)
    elif name == "get_scheduling_recommendations":
        return await _get_scheduling_recommendations(args)
    else:
        return {"status": "error", "message": f"Unknown tool: {name}"}


async def _search_knowledge(args: Dict[str, Any]) -> Dict[str, Any]:
    query = args.get("query", "")
    category = args.get("category")

    try:
        from domain.knowledge.vector_store import vector_store

        if vector_store:
            results = await vector_store.search(query, top_k=5, category=category)
            return {"status": "ok", "items": results}
    except ImportError:
        pass

    all_knowledge = db.get_all_knowledge()
    items = []
    q_lower = query.lower()

    for cat, entries in all_knowledge.items():
        if category and cat != category:
            continue
        for entry in entries:
            title = entry.get("title", "")
            desc = entry.get("description", "")
            if q_lower in title.lower() or q_lower in desc.lower():
                items.append(
                    {
                        "text": f"{title}: {desc[:200]}",
                        "score": 0.5,
                        "source": entry.get("id", ""),
                        "category": cat,
                    }
                )
                if len(items) >= 5:
                    break
        if len(items) >= 5:
            break

    return {"status": "ok", "items": items}


async def _get_trend_data(args: Dict[str, Any]) -> Dict[str, Any]:
    period = args.get("period", "7d")
    metric = args.get("metric", "total")

    try:
        from domain.metrics import compute_analytics

        analytics = compute_analytics(db.get_all_data(), period=period, metric=metric)
        return {"status": "ok", "data": analytics}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


async def _get_device_status(args: Dict[str, Any]) -> Dict[str, Any]:
    device_id = args.get("device_id")

    try:
        all_data = db.get_all_data()
        devices: Dict[str, Dict[str, Any]] = {}

        for event in all_data:
            did = event.get("device_id", "unknown")
            if device_id and did != device_id:
                continue
            if did not in devices:
                devices[did] = {
                    "device_id": did,
                    "device_name": event.get("device_name", did),
                    "total_alerts": 0,
                    "last_alert": None,
                    "last_alarm_level": None,
                }
            devices[did]["total_alerts"] += 1
            ts = event.get("timestamp")
            devices[did]["last_alert"] = (
                datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M:%S") if ts else event.get("created_at")
            )
            devices[did]["last_alarm_level"] = event.get("alarm_level")

        return {"status": "ok", "devices": list(devices.values())}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


async def _get_device_health(args: Dict[str, Any]) -> Dict[str, Any]:
    device_id = args.get("device_id")

    try:
        all_data = db.get_all_data()
        devices: Dict[str, Dict[str, Any]] = {}

        for event in all_data:
            did = event.get("device_id", "unknown")
            if device_id and did != device_id:
                continue
            if did not in devices:
                devices[did] = {
                    "device_id": did,
                    "device_name": event.get("device_name", did),
                    "status": "unknown",
                    "last_seen": None,
                    "fault_count_7d": 0,
                }
            devices[did]["status"] = event.get("device_status", "unknown")
            ts = event.get("timestamp")
            devices[did]["last_seen"] = (
                datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M:%S") if ts else event.get("created_at")
            )
            if event.get("device_status") == "fault":
                devices[did]["fault_count_7d"] += 1

        return {"status": "ok", "devices": list(devices.values())}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


async def _get_inspection_tasks(args: Dict[str, Any]) -> Dict[str, Any]:
    rail_section = args.get("rail_section")
    status = args.get("status")

    try:
        from storage.inspection_repository import inspection_repo

        tasks = inspection_repo.get_all()
        if rail_section:
            tasks = [t for t in tasks if t.get("rail_section") == rail_section]
        if status:
            tasks = [t for t in tasks if t.get("status") == status]

        summary = [
            {
                "id": t.get("id"),
                "rail_section": t.get("rail_section"),
                "status": t.get("status"),
                "resource_name": t.get("resource_name"),
                "planned_start": t.get("planned_start"),
                "planned_end": t.get("planned_end"),
            }
            for t in tasks[:20]
        ]
        return {"status": "ok", "total": len(tasks), "tasks": summary}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


async def _get_scheduling_recommendations(args: Dict[str, Any]) -> Dict[str, Any]:
    try:
        from domain.inspection_scheduling import compute_scheduling
        from storage.inspection_repository import inspection_repo
        from storage.repository import detection_repo

        result = compute_scheduling(detection_repo.get_all(), inspection_repo.get_all())
        return {"status": "ok", **result}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}
