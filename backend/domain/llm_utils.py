"""Shared LLM utilities: tool-calling loop, JSON extraction, confidence ranges."""
import json
import logging
from typing import Any, Callable, Coroutine, Dict, List, Optional

from openai import AsyncOpenAI

from domain.tool_executor import safe_parse_args

logger = logging.getLogger(__name__)

CONFIDENCE_RANGES = {
    "紧急告警": (0.78, 0.99),
    "重要告警": (0.40, 0.92),
    "一般告警": (0.05, 0.97),
}

ToolExecutor = Callable[[str, Dict[str, Any]], Coroutine[Any, Any, Dict[str, Any]]]


def extract_json(text: Optional[str]) -> Dict[str, Any]:
    """Best-effort extraction of a JSON object from AI text output."""
    text = (text or "").strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        try:
            obj = json.loads(text[start:end + 1])
            if isinstance(obj, dict):
                return obj
        except json.JSONDecodeError:
            pass
    return {}


async def run_tool_calling_loop(
    client: AsyncOpenAI,
    model: str,
    messages: List[Dict[str, Any]],
    tools: Optional[List[Dict[str, Any]]],
    tool_executor: ToolExecutor,
    max_iterations: int = 3,
) -> tuple:
    """Execute the LLM tool-calling loop.

    Returns (final_content, collected_tool_calls).
    - final_content: the assistant's final text response (or "" if max iterations hit)
    - collected_tool_calls: list of {name, args, result} dicts
    """
    collected_tool_calls: List[Dict[str, Any]] = []

    for _ in range(max_iterations):
        create_kwargs: Dict[str, Any] = {"model": model, "messages": messages}
        if tools:
            create_kwargs["tools"] = tools

        completion = await client.chat.completions.create(**create_kwargs)
        choice = completion.choices[0]
        assistant_msg = choice.message

        if not assistant_msg.tool_calls:
            return assistant_msg.content or "", collected_tool_calls

        messages.append({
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
        })

        for tc in assistant_msg.tool_calls:
            parsed_args = safe_parse_args(tc.function.arguments)
            try:
                tool_result = await tool_executor(tc.function.name, parsed_args)
            except Exception as e:
                logger.error("Tool execution error [%s]: %s", tc.function.name, str(e))
                tool_result = {"status": "error", "message": str(e)[:200]}
            collected_tool_calls.append({
                "name": tc.function.name,
                "args": parsed_args,
                "result": tool_result,
            })
            messages.append({
                "role": "tool",
                "content": json.dumps(tool_result, ensure_ascii=False),
                "tool_call_id": tc.id,
            })

    return "", collected_tool_calls
