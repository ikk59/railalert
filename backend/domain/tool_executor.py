"""Tool executor for Tool Calling - dispatches tool calls to implementations."""
import asyncio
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
                        "description": "统计周期",
                    },
                    "metric": {
                        "type": "string",
                        "enum": ["total", "by_level", "by_type"],
                        "description": "统计维度",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_device_status",
            "description": "查询设备运行状态和告警统计",
            "parameters": {
                "type": "object",
                "properties": {
                    "device_id": {
                        "type": "string",
                        "description": "设备ID（可选，不传返回所有设备）",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_device_health",
            "description": "查询设备健康度评估（故障率、在线率）",
            "parameters": {
                "type": "object",
                "properties": {
                    "device_id": {
                        "type": "string",
                        "description": "设备ID（可选）",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_inspection_tasks",
            "description": "查询巡检任务列表和状态",
            "parameters": {
                "type": "object",
                "properties": {
                    "rail_section": {
                        "type": "string",
                        "description": "区段筛选（可选）",
                    },
                    "status": {
                        "type": "string",
                        "enum": ["待执行", "执行中", "已完成"],
                        "description": "状态筛选（可选）",
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_scheduling_recommendations",
            "description": "获取智能巡检排班建议",
            "parameters": {
                "type": "object",
                "properties": {},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_inspection_detail",
            "description": "查询单个巡检任务详情，可附带该区段关联告警摘要",
            "parameters": {
                "type": "object",
                "properties": {
                    "task_id": {
                        "type": "string",
                        "description": "巡检任务 ID（必填）",
                    },
                    "include_alerts": {
                        "type": "boolean",
                        "description": "是否附带该区段告警统计（可选，默认 true）",
                    },
                },
                "required": ["task_id"],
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
    elif name == "get_inspection_detail":
        return await _get_inspection_detail(args)
    else:
        return {"status": "error", "message": f"Unknown tool: {name}"}


async def _search_knowledge(args: Dict[str, Any]) -> Dict[str, Any]:
    query = args.get("query", "")
    category = args.get("category")

    try:
        from domain.knowledge.vector_store import vector_store

        if vector_store:
            results = await vector_store.search(query, top_k=5, category=category)
            if results:
                return {"status": "ok", "items": results}
    except ImportError:
        pass

    all_knowledge = await asyncio.to_thread(db.get_all_knowledge)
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

        all_data = await asyncio.to_thread(db.get_all_data)
        analytics = compute_analytics(all_data, period=period, metric=metric)
        return {"status": "ok", "data": analytics}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


def _aggregate_devices(all_data: List[Dict[str, Any]], device_id: str = None) -> Dict[str, Dict[str, Any]]:
    """Shared device aggregation logic for status and health queries."""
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
                "status": "unknown",
                "last_seen": None,
                "fault_count": 0,
            }
        d = devices[did]
        d["total_alerts"] += 1
        ts = event.get("timestamp")
        time_str = datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M:%S") if ts else event.get("created_at")
        d["last_alert"] = time_str
        d["last_seen"] = time_str
        d["last_alarm_level"] = event.get("alarm_level")
        d["status"] = event.get("device_status", "unknown")
        if event.get("device_status") == "fault":
            d["fault_count"] += 1
    return devices


async def _get_device_status(args: Dict[str, Any]) -> Dict[str, Any]:
    device_id = args.get("device_id")
    try:
        all_data = await asyncio.to_thread(db.get_all_data)
        devices = _aggregate_devices(all_data, device_id)
        result = [
            {
                "device_id": d["device_id"],
                "device_name": d["device_name"],
                "total_alerts": d["total_alerts"],
                "last_alert": d["last_alert"],
                "last_alarm_level": d["last_alarm_level"],
            }
            for d in devices.values()
        ]
        return {"status": "ok", "devices": result}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


async def _get_device_health(args: Dict[str, Any]) -> Dict[str, Any]:
    device_id = args.get("device_id")
    try:
        all_data = await asyncio.to_thread(db.get_all_data)
        devices = _aggregate_devices(all_data, device_id)
        result = [
            {
                "device_id": d["device_id"],
                "device_name": d["device_name"],
                "status": d["status"],
                "last_seen": d["last_seen"],
                "fault_count": d["fault_count"],
            }
            for d in devices.values()
        ]
        return {"status": "ok", "devices": result}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


async def _get_inspection_tasks(args: Dict[str, Any]) -> Dict[str, Any]:
    rail_section = args.get("rail_section")
    status = args.get("status")

    try:
        from storage.inspection_repository import inspection_repo

        tasks = await asyncio.to_thread(inspection_repo.get_all)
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

        def _compute():
            return compute_scheduling(detection_repo.get_all(), inspection_repo.get_all())

        result = await asyncio.to_thread(_compute)
        return {"status": "ok", **result}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}


async def _get_inspection_detail(args: Dict[str, Any]) -> Dict[str, Any]:
    task_id = args.get("task_id")
    include_alerts = args.get("include_alerts", True)

    if not task_id:
        return {"status": "error", "message": "task_id is required"}

    try:
        from storage.inspection_repository import inspection_repo

        task = await asyncio.to_thread(inspection_repo.get_by_id, task_id)
        if not task:
            return {"status": "error", "message": f"Inspection not found: {task_id}"}

        result: Dict[str, Any] = {
            "status": "ok",
            "task": {
                "id": task.get("id"),
                "title": task.get("title"),
                "rail_section": task.get("rail_section"),
                "area": task.get("area"),
                "status": task.get("status"),
                "priority": task.get("priority"),
                "assignee_type": task.get("assignee_type"),
                "assignee_name": task.get("assignee_name"),
                "planned_start": task.get("planned_start"),
                "planned_end": task.get("planned_end"),
                "actual_start": task.get("actual_start"),
                "actual_end": task.get("actual_end"),
                "progress": task.get("progress"),
                "result": task.get("result"),
            },
        }

        if include_alerts:
            rail_section = task.get("rail_section")
            if rail_section:
                summary = await asyncio.to_thread(
                    db.get_alerts_summary_by_section, rail_section
                )
                result["alerts_summary"] = summary

        return result
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}
