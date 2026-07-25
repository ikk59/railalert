"""AI 对话路由：角色、会话 CRUD、消息（限流）、汇总导出。"""
import logging
import uuid
from datetime import datetime
from typing import Dict, Optional

from fastapi import APIRouter, HTTPException, Request

import db
from domain import chat_engine as domain_chat
from domain.roles import ROLES_BY_KEY, ROLE_DEFINITIONS
from openai_client import TEXT_MODEL, get_openai_client
from rate_limit import limiter

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/api/chat/roles")
def get_chat_roles():
    return [
        {"key": r["key"], "name": r["name"], "description": r["description"], "icon": r["icon"]}
        for r in ROLE_DEFINITIONS
    ]


@router.get("/api/chat/conversations")
def get_chat_conversations(role: Optional[str] = None):
    return db.get_conversations(role)


@router.post("/api/chat/conversations")
def create_chat_conversation(payload: Dict):
    role = payload.get("role")
    if not role:
        raise HTTPException(status_code=422, detail="role is required")
    if role not in ROLES_BY_KEY:
        raise HTTPException(status_code=422, detail=f"Invalid role: {role}")
    conv_id = uuid.uuid4().hex
    title = payload.get("title") or ROLES_BY_KEY[role]["name"]
    data = {
        "id": conv_id,
        "role": role,
        "title": title,
        "created_at": datetime.now().isoformat(),
    }
    db.save_conversation(data)
    return {"id": conv_id, "role": role, "title": title, "created_at": data["created_at"]}


@router.delete("/api/chat/conversations/{conv_id}")
def delete_chat_conversation(conv_id: str):
    conv = db.get_conversation(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    db.delete_conversation(conv_id)
    return {"status": "deleted"}


@router.get("/api/chat/conversations/{conv_id}/messages")
def get_chat_messages(conv_id: str):
    conv = db.get_conversation(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return db.get_messages(conv_id)


@router.post("/api/chat/conversations/{conv_id}/messages")
@limiter.limit("30/minute")
async def send_chat_message(request: Request, conv_id: str, payload: Dict):
    conv = db.get_conversation(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    user_content = payload.get("content", "")
    image_base64 = payload.get("image_base64")

    if not user_content and not image_base64:
        raise HTTPException(status_code=422, detail="content or image_base64 required")

    history = db.get_messages(conv_id)

    user_msg = {
        "id": uuid.uuid4().hex,
        "conversation_id": conv_id,
        "role": "user",
        "content": user_content,
        "image_url": image_base64 if image_base64 else None,
        "created_at": datetime.now().isoformat(),
    }
    db.save_message(user_msg)

    history_for_ai = [
        {
            "role": m["role"],
            "content": m["content"],
            "image_url": m.get("image_url"),
        }
        for m in history
        if m["role"] in ("user", "assistant")
    ]

    if domain_chat.chat_engine is None:
        raise HTTPException(status_code=503, detail="AI chat engine not initialized")

    result = await domain_chat.chat_engine.chat(
        role_key=conv["role"],
        history=history_for_ai,
        user_content=user_content,
        image_base64=image_base64,
        conversation_id=conv_id,
    )

    assistant_msg = {
        "id": uuid.uuid4().hex,
        "conversation_id": conv_id,
        "role": "assistant",
        "content": result["content"],
        "cited_knowledge": result.get("cited_knowledge"),
        "tool_calls": result.get("tool_calls"),
        "created_at": datetime.now().isoformat(),
    }
    db.save_message(assistant_msg)

    return {
        "id": assistant_msg["id"],
        "role": "assistant",
        "content": result["content"],
        "cited_knowledge": result.get("cited_knowledge", []),
        "tool_calls": result.get("tool_calls", []),
        "created_at": assistant_msg["created_at"],
    }


@router.post("/api/chat/export")
@limiter.limit("10/minute")
async def export_chat_summary(request: Request, payload: Dict):
    conversation_ids = payload.get("conversation_ids", [])
    if not conversation_ids:
        raise HTTPException(status_code=422, detail="conversation_ids required")

    sections = []
    for cid in conversation_ids:
        conv = db.get_conversation(cid)
        if not conv:
            continue
        msgs = db.get_messages(cid)
        role_name = ROLES_BY_KEY.get(conv["role"], {}).get("name", conv["role"])
        lines = [f"## 对话：{conv['title']}", f"**角色**：{role_name}", ""]
        for m in msgs:
            if m["role"] == "user":
                lines.append(f"**用户**：{m['content']}")
            elif m["role"] == "assistant":
                lines.append(f"**{role_name}**：{m['content']}")
        sections.append("\n".join(lines))

    conversation_text = "\n\n---\n\n".join(sections)

    if not conversation_text.strip():
        raise HTTPException(status_code=404, detail="No messages found in selected conversations")

    export_prompt = (
        "你是铁路轨道监测系统的分析报告撰写专家。\n\n"
        "以下是用户与系统 AI 的多段对话记录（涉及不同角色）。\n"
        "请汇总生成一份结构化的分析报告（Markdown 格式），包含：\n\n"
        "1. **概述**：本次分析涉及的主要议题\n"
        "2. **各角色关键观点**：按角色分别总结核心观点\n"
        "3. **共识与分歧**：各角色之间一致的地方和不同意见\n"
        "4. **风险发现**：识别出的主要风险和问题\n"
        "5. **处置建议**：综合各角色意见的处置建议\n\n"
        "报告应简洁专业，突出重点。使用中文。\n\n"
        "---\n\n"
        f"{conversation_text}"
    )

    try:
        completion = await get_openai_client().chat.completions.create(
            model=TEXT_MODEL,
            messages=[{"role": "user", "content": export_prompt}],
        )
        content = completion.choices[0].message.content or ""
        return {
            "content": content,
            "conversation_count": len(sections),
            "filename": f"分析报告_{datetime.now().strftime('%Y%m%d_%H%M%S')}.md",
        }
    except Exception as e:
        logger.error("Export summary error: %s", str(e))
        raise HTTPException(status_code=500, detail="AI 汇总生成失败")
