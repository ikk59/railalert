"""Chat engine for multi-turn AI conversations with role, vision, and tool support."""
import json
import logging
import uuid
from typing import Any, Dict, List, Optional

from openai import AsyncOpenAI

from domain.roles import ROLES_BY_KEY
from domain.tool_executor import TOOLS_DEFINITION, safe_parse_args

import db

logger = logging.getLogger(__name__)

CATEGORY_LABEL = {
    "devices": "设备档案",
    "repairs": "维修记录",
    "regulations": "规章",
    "cases": "历史案例",
}


class ChatEngine:
    """Multi-turn chat engine with role, vision, and tool calling support."""

    def __init__(self, client: Optional[AsyncOpenAI] = None, model: str = "qwen-turbo"):
        self._client = client
        self._model = model
        self._vl_model = "qwen-vl-plus"
        self._tool_executor = None

    def set_tool_executor(self, executor) -> None:
        self._tool_executor = executor

    async def chat(
        self,
        role_key: str,
        history: List[Dict[str, Any]],
        user_content: str,
        image_base64: Optional[str] = None,
        conversation_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        if not self._client:
            return {
                "content": "AI 客户端未配置，无法进行分析。",
                "cited_knowledge": [],
                "tool_calls": [],
            }

        role_def = ROLES_BY_KEY.get(role_key)
        if not role_def:
            return {
                "content": f"未知角色: {role_key}",
                "cited_knowledge": [],
                "tool_calls": [],
            }

        messages: List[Dict[str, Any]] = [
            {"role": "system", "content": role_def["system_prompt"]}
        ]

        for msg in history:
            if msg["role"] == "user":
                content: Any = msg["content"]
                if msg.get("image_url"):
                    content = [
                        {"type": "text", "text": msg["content"]},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{msg['image_url']}"},
                        },
                    ]
                messages.append({"role": "user", "content": content})
            elif msg["role"] == "assistant":
                messages.append({"role": "assistant", "content": msg["content"]})
            elif msg["role"] == "tool":
                messages.append(
                    {
                        "role": "tool",
                        "content": msg["content"],
                        "tool_call_id": msg.get("tool_call_id", ""),
                    }
                )

        if image_base64:
            user_msg_content: Any = [
                {"type": "text", "text": user_content},
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:image/jpeg;base64,{image_base64}"},
                },
            ]
        else:
            user_msg_content = user_content
        messages.append({"role": "user", "content": user_msg_content})

        has_image = image_base64 is not None or any(
            m.get("image_url") for m in messages if m["role"] == "user" and isinstance(m.get("content"), list)
        )
        model = self._vl_model if has_image else self._model

        allowed_tools = role_def.get("tools")
        role_tools = (
            [t for t in TOOLS_DEFINITION if t["function"]["name"] in allowed_tools]
            if allowed_tools
            else TOOLS_DEFINITION
        )

        collected_tool_calls: List[Dict[str, Any]] = []
        max_iterations = 5

        for _ in range(max_iterations):
            try:
                completion = await self._client.chat.completions.create(
                    model=model,
                    messages=messages,
                    tools=role_tools or None,
                )
                choice = completion.choices[0]
                assistant_msg = choice.message

                if assistant_msg.tool_calls:
                    messages.append(
                        {
                            "role": "assistant",
                            "content": assistant_msg.content or "",
                            "tool_calls": [
                                {
                                    "id": tc.id,
                                    "type": "function",
                                    "function": {
                                        "name": tc.function.name,
                                        "arguments": tc.function.arguments,
                                    },
                                }
                                for tc in assistant_msg.tool_calls
                            ],
                        }
                    )

                    for tc in assistant_msg.tool_calls:
                        parsed_args = safe_parse_args(tc.function.arguments)
                        tool_result = await self._execute_tool(
                            tc.function.name, parsed_args
                        )
                        collected_tool_calls.append(
                            {
                                "name": tc.function.name,
                                "args": parsed_args,
                                "result": tool_result,
                            }
                        )
                        messages.append(
                            {
                                "role": "tool",
                                "content": json.dumps(tool_result, ensure_ascii=False),
                                "tool_call_id": tc.id,
                            }
                        )
                    continue
                else:
                    final_content = assistant_msg.content or ""
                    cited = self._extract_cited_knowledge(collected_tool_calls, conversation_id)
                    return {
                        "content": final_content,
                        "cited_knowledge": cited,
                        "tool_calls": collected_tool_calls,
                    }

            except Exception as e:
                logger.error("Chat engine error: %s", str(e))
                return {
                    "content": f"AI 分析异常：{str(e)[:200]}",
                    "cited_knowledge": [],
                    "tool_calls": collected_tool_calls,
                }

        return {
            "content": "分析轮次已达上限，请简化问题后重试。",
            "cited_knowledge": self._extract_cited_knowledge(collected_tool_calls),
            "tool_calls": collected_tool_calls,
        }

    async def _execute_tool(self, name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        if not self._tool_executor:
            return {"status": "unavailable", "message": "工具执行器未配置"}
        try:
            return await self._tool_executor(name, args)
        except Exception as e:
            logger.error("Tool execution error [%s]: %s", name, str(e))
            return {"status": "error", "message": str(e)[:200]}

    def _extract_cited_knowledge(
        self, tool_calls: List[Dict[str, Any]], conversation_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        cited = []
        for tc in tool_calls:
            if tc["name"] == "search_knowledge" and tc["result"].get("items"):
                for item in tc["result"]["items"]:
                    cited.append(
                        {
                            "text": item.get("text", "")[:200],
                            "score": item.get("score", 0),
                            "source": item.get("source", ""),
                            "category": item.get("category", ""),
                        }
                    )

        title_lookup: Dict[str, Dict[str, str]] = {}
        try:
            all_knowledge = db.get_all_knowledge()
            for _cat, entries in all_knowledge.items():
                for entry in entries:
                    kid = entry.get("id")
                    if not kid:
                        continue
                    title_lookup[kid] = {
                        "title": entry.get("title", ""),
                        "category": entry.get("category", entry.get("bucket", "")),
                    }
        except Exception as e:
            logger.warning("构建知识 lookup 失败: %s", e)

        for c in cited:
            source = c.get("source", "")
            info = title_lookup.get(source, {})
            c["title"] = info.get("title", "")
            cat_key = info.get("category", "") or c.get("category", "")
            c["full_category"] = CATEGORY_LABEL.get(cat_key, cat_key)

        source_ids = [c["source"] for c in cited if c.get("source")]
        db.increment_knowledge_reference_counts(
            source_ids, "chat_message", conversation_id or "unknown"
        )
        return cited


chat_engine: Optional[ChatEngine] = None
