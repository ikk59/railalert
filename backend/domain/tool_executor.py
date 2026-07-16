"""Tool executor for Tool Calling - dispatches tool calls to implementations."""
import logging
from typing import Any, Dict

import db

logger = logging.getLogger(__name__)


async def execute_tool(name: str, args: Dict[str, Any]) -> Dict[str, Any]:
    """Execute a tool by name with given arguments."""
    if name == "search_knowledge":
        return await _search_knowledge(args)
    elif name == "get_trend_data":
        return await _get_trend_data(args)
    elif name == "get_device_status":
        return await _get_device_status(args)
    else:
        return {"status": "error", "message": f"Unknown tool: {name}"}


async def _search_knowledge(args: Dict[str, Any]) -> Dict[str, Any]:
    query = args.get("query", "")
    category = args.get("category")

    try:
        from domain.knowledge.vector_store import vector_store

        if vector_store:
            results = vector_store.search(query, top_k=5, category=category)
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

        analytics = compute_analytics(db.get_all_data())
        return {"status": "ok", "period": period, "metric": metric, "data": analytics}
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
            devices[did]["last_alert"] = event.get("timestamp") or event.get("created_at")
            devices[did]["last_alarm_level"] = event.get("alarm_level")

        return {"status": "ok", "devices": list(devices.values())}
    except Exception as e:
        return {"status": "error", "message": str(e)[:200]}
