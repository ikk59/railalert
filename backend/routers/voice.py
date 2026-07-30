"""语音 API 路由：完整对话 + 快捷问答。"""
import base64
import logging
import uuid
from datetime import datetime
from typing import Dict, Optional

from fastapi import APIRouter, HTTPException, Request

import db
from domain.voice_agent import voice_chat
from domain.tts_service import synthesize_speech
from domain.roles import ROLES_BY_KEY
from domain.tool_executor import execute_tool
from rate_limit import limiter

logger = logging.getLogger(__name__)

router = APIRouter()


def _build_quick_context(
    rail_section: Optional[str], task_id: Optional[str]
) -> Optional[str]:
    """聚合任务详情 + 区段告警摘要为中文上下文段落（≤400 字）。"""
    from storage.inspection_repository import inspection_repo

    parts = []

    if task_id:
        task = inspection_repo.get_by_id(task_id)
        if task:
            parts.append(
                f"当前巡检任务：{task.get('title') or task_id}。"
                f"区段 {task.get('rail_section')}，区域 {task.get('area')}。"
                f"状态 {task.get('status')}，优先级 {task.get('priority')}。"
                f"执行人 {task.get('assignee_type')} {task.get('assignee_name')}。"
                f"计划 {task.get('planned_start')} 至 {task.get('planned_end')}。"
            )
            rail_section = rail_section or task.get("rail_section")

    if rail_section:
        summary = db.get_alerts_summary_by_section(rail_section)
        total = summary["total"]
        by_level = summary.get("by_level", {})
        level_desc = "、".join(
            f"{k} {v}" for k, v in by_level.items() if v > 0
        ) or "无"
        last_type = summary.get("last_alert_type") or "无"
        last_at = summary.get("last_alert_at") or "无"
        parts.append(
            f"区段 {rail_section} 今日告警 {total} 条，"
            f"其中 {level_desc}。最近一次 {last_type}，时间 {last_at}。"
        )

    if not parts:
        return None
    text = " ".join(parts)
    return text[:400]


def _build_voice_context(user_text: str) -> Optional[str]:
    """根据用户输入关键词自动聚合最近告警/巡检/设备数据作为上下文。"""
    parts = []

    recent_events = db.get_all_data()
    if recent_events:
        latest = recent_events[-1]
        ts = latest.get("timestamp") or latest.get("created_at", "未知")
        parts.append(
            f"最近一条检测数据：设备 {latest.get('device_name', 'unknown')}，"
            f"告警级别 {latest.get('alarm_level', '未知')}，"
            f"告警类型 {latest.get('alarm_type', '未知')}，"
            f"时间 {ts}，"
            f"区段 {latest.get('rail_section', '未知')}。"
        )

    total_count = len(recent_events) if recent_events else 0
    if total_count > 0:
        from collections import Counter
        level_counts = Counter(
            e.get("alarm_level", "未知") for e in recent_events[-50:]
        )
        level_str = "、".join(f"{k} {v}条" for k, v in level_counts.items())
        parts.append(f"最近 50 条告警统计：{level_str}。共 {total_count} 条历史数据。")

    from storage.inspection_repository import inspection_repo
    tasks = inspection_repo.get_all()
    active = [t for t in tasks if t.get("status") in ("待执行", "执行中")]
    if active:
        task_names = "、".join(
            f"{t.get('title', t.get('id'))}[{t.get('status')}]"
            for t in active[:5]
        )
        parts.append(f"当前活跃巡检任务：{task_names}。")

    if not parts:
        return None
    return " ".join(parts)[:600]


@router.post("/api/voice/chat")
@limiter.limit("30/minute")
async def voice_chat_endpoint(request: Request, payload: Dict):
    text = (payload.get("text") or "").strip()
    role = payload.get("role", "safety_expert")
    conversation_id = payload.get("conversation_id")

    if not text:
        raise HTTPException(status_code=422, detail="text is required")
    if role not in ROLES_BY_KEY:
        raise HTTPException(status_code=422, detail=f"Invalid role: {role}")
    if not conversation_id:
        raise HTTPException(status_code=422, detail="conversation_id is required")

    conv = db.get_conversation(conversation_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    history = db.get_messages(conversation_id)
    history_for_ai = [
        {"role": m["role"], "content": m["content"]}
        for m in history
        if m["role"] in ("user", "assistant")
    ]

    user_msg = {
        "id": uuid.uuid4().hex,
        "conversation_id": conversation_id,
        "role": "user",
        "content": text,
        "created_at": datetime.now().isoformat(),
    }
    db.save_message(user_msg)

    result = await voice_chat(
        role_key=role,
        history=history_for_ai,
        user_content=text,
        context_text=_build_voice_context(text),
        tool_executor=execute_tool,
    )

    content = result.get("content", "")
    audio_base64 = None
    audio_format = None

    tts_result = await synthesize_speech(content)
    if tts_result:
        audio_bytes, audio_format = tts_result
        audio_base64 = base64.b64encode(audio_bytes).decode("utf-8")

    assistant_msg = {
        "id": uuid.uuid4().hex,
        "conversation_id": conversation_id,
        "role": "assistant",
        "content": content,
        "audio_base64": audio_base64,
        "audio_format": audio_format,
        "created_at": datetime.now().isoformat(),
    }
    db.save_message(assistant_msg)

    return {
        "id": assistant_msg["id"],
        "content": content,
        "audio_base64": audio_base64,
        "audio_format": audio_format,
        "cited_knowledge": [],
        "created_at": assistant_msg["created_at"],
    }


@router.post("/api/voice/quick")
@limiter.limit("20/minute")
async def voice_quick_endpoint(request: Request, payload: Dict):
    text = (payload.get("text") or "").strip()
    if not text:
        raise HTTPException(status_code=422, detail="text is required")

    rail_section = payload.get("rail_section") or None
    task_id = payload.get("task_id") or None
    context_text = _build_quick_context(rail_section, task_id)

    result = await voice_chat(
        role_key="dispatch_cmd",
        history=[],
        user_content=text,
        context_text=context_text,
        tool_executor=execute_tool,
    )

    content = result.get("content", "")
    audio_base64 = None
    audio_format = None

    tts_result = await synthesize_speech(content)
    if tts_result:
        audio_bytes, audio_format = tts_result
        audio_base64 = base64.b64encode(audio_bytes).decode("utf-8")

    return {
        "content": content,
        "audio_base64": audio_base64,
        "audio_format": audio_format,
        "detail_url": "/ai",
    }


@router.get("/api/voice/messages/{message_id}/audio")
async def get_message_audio(message_id: str):
    audio_data = db.get_message_audio(message_id)
    if not audio_data or not audio_data.get("audio_base64"):
        raise HTTPException(status_code=404, detail="Audio not found for this message")
    return {
        "audio_base64": audio_data["audio_base64"],
        "audio_format": audio_data["audio_format"],
    }
