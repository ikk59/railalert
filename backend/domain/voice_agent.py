"""语音 Agent 提示词 + 语音对话入口。

复用 run_tool_calling_loop 基础设施，支持工具调用获取实时数据。
"""
import logging
from typing import Any, Callable, Coroutine, Dict, List, Optional

from domain.llm_utils import run_tool_calling_loop, ToolExecutor
from domain.roles import ROLES_BY_KEY
from domain.tool_executor import TOOLS_DEFINITION
from openai_client import TEXT_MODEL, get_openai_client

logger = logging.getLogger(__name__)

VOICE_RESPONSE_CONSTRAINT = (
    "\n\n回复格式约束（语音朗读场景，必须严格遵守）：\n"
    "- 口语化短句，每句不超过 20 字\n"
    "- 总字数严格控制在 150 字以内\n"
    "- 禁止使用编号列表、Markdown 格式、特殊符号\n"
    "- 使用自然停顿，句号代替分号\n"
    "- 适合语音朗读的节奏和语气"
)


async def voice_chat(
    role_key: str,
    history: List[Dict[str, Any]],
    user_content: str,
    context_text: Optional[str] = None,
    tool_executor: Optional[ToolExecutor] = None,
) -> Dict[str, Any]:
    """语音对话入口，返回 { content } 或 { error }。"""
    role_def = ROLES_BY_KEY.get(role_key)
    if not role_def:
        return {"content": f"未知角色: {role_key}"}

    client = get_openai_client()
    if not client:
        return {"content": "AI 客户端未配置，无法进行分析。"}

    system_prompt = role_def["system_prompt"] + VOICE_RESPONSE_CONSTRAINT
    if context_text:
        trimmed = context_text.strip()[:800]
        system_prompt += f"\n\n[当前上下文]\n{trimmed}\n[上下文结束]"

    messages: List[Dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    for msg in history:
        if msg["role"] in ("user", "assistant"):
            messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": user_content})

    allowed_tools = role_def.get("tools")
    role_tools = (
        [t for t in TOOLS_DEFINITION if t["function"]["name"] in allowed_tools]
        if allowed_tools
        else TOOLS_DEFINITION
    )

    async def _noop_executor(name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        return {"status": "error", "message": f"工具执行器未配置: {name}"}

    executor = tool_executor or _noop_executor
    tools = role_tools if tool_executor else None

    try:
        final_content, _ = await run_tool_calling_loop(
            client=client,
            model=TEXT_MODEL,
            messages=messages,
            tools=tools,
            tool_executor=executor,
            max_iterations=3,
        )
    except Exception as e:
        logger.error("语音对话异常: %s", str(e))
        return {"content": f"AI 分析异常：{str(e)[:200]}"}

    if not final_content:
        final_content = "抱歉，未能生成有效回复，请重试。"

    return {"content": final_content}
