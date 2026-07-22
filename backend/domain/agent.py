"""Agent engine for automated alert analysis with tool calling and reasoning chain."""
import json
import logging
from typing import Any, Dict, List, Optional

from openai import AsyncOpenAI

from domain.tool_executor import TOOLS_DEFINITION, execute_tool

logger = logging.getLogger(__name__)

AGENT_PROMPT = (
    "你是铁路轨道监测系统的智能告警分析 Agent。\n"
    "根据告警数据，你可以调用工具收集上下文信息，然后给出结构化分析。\n\n"
    "可用工具：\n"
    "- search_knowledge: 搜索知识库（规章、案例、设备档案）\n"
    "- get_trend_data: 查询告警趋势\n"
    "- get_device_status: 查询设备状态\n\n"
    "告警数据：\n{event_json}\n\n"
    "请先调用必要的工具收集信息，然后以 JSON 格式返回：\n"
    "{{\n"
    '  "suggested_action": "confirm" 或 "ignore" 或 "escalate",\n'
    '  "confidence": 0.0到1.0之间的数字,\n'
    '  "reasoning_steps": [\n'
    '    {{"title": "步骤标题", "content": "详细说明"}},\n'
    "    ...\n"
    "  ],\n"
    '  "final_reasoning": "综合结论（简短中文）"\n'
    "}}"
)


class AgentDecision:
    """Represents an Agent's decision on an alert."""

    def __init__(
        self,
        alarm_id: str,
        source: str,
        action: str,
        confidence: float,
        reasoning: str,
        tool_calls: Optional[List[Dict[str, Any]]] = None,
        reasoning_steps: Optional[List[Dict[str, str]]] = None,
    ):
        self.alarm_id = alarm_id
        self.source = source
        self.action = action
        self.confidence = confidence
        self.reasoning = reasoning
        self.tool_calls = tool_calls or []
        self.reasoning_steps = reasoning_steps or []

    def to_dict(self) -> Dict[str, Any]:
        return {
            "alarm_id": self.alarm_id,
            "source": self.source,
            "action": self.action,
            "confidence": self.confidence,
            "reasoning": self.reasoning,
            "tool_calls": self.tool_calls,
            "reasoning_steps": self.reasoning_steps,
        }


class AgentEngine:
    """Agent engine with rule-based, AI-based, and tool-calling analysis."""

    def __init__(self, client: Optional[AsyncOpenAI] = None, model: str = "qwen-plus"):
        self._client = client
        self._model = model
        self._tool_executor = execute_tool

    def set_tool_executor(self, executor) -> None:
        self._tool_executor = executor

    def rules_analyze(self, data: Dict[str, Any]) -> Optional[AgentDecision]:
        """Rule-based quick analysis. Returns None if rules don't match."""
        alarm_id = data.get("alarm_id", "unknown")
        confidence = data.get("confidence", 0)
        alarm_level = data.get("alarm_level", "")

        if confidence < 0.2:
            return AgentDecision(
                alarm_id=alarm_id,
                source="rule",
                action="ignore",
                confidence=0.9,
                reasoning=f"置信度 {confidence:.2f} < 0.2，误报可能性极高",
            )

        if alarm_level == "一般告警" and confidence > 0.95:
            return AgentDecision(
                alarm_id=alarm_id,
                source="rule",
                action="confirm",
                confidence=0.85,
                reasoning=f"一般告警，置信度 {confidence:.2f} > 0.95，可自动确认",
            )

        return None

    async def ai_analyze(self, data: Dict[str, Any]) -> AgentDecision:
        """AI-based analysis with tool calling loop."""
        alarm_id = data.get("alarm_id", "unknown")

        if not self._client:
            logger.warning("Agent AI 分析：未配置 AI 客户端，使用默认建议")
            return AgentDecision(
                alarm_id=alarm_id,
                source="ai",
                action="confirm",
                confidence=0.5,
                reasoning="AI 客户端未配置，建议人工审核",
            )

        prompt = AGENT_PROMPT.format(
            event_json=json.dumps(data, ensure_ascii=False, indent=2)
        )

        messages: List[Dict[str, Any]] = [{"role": "user", "content": prompt}]
        collected_tool_calls: List[Dict[str, Any]] = []
        max_iterations = 3

        try:
            logger.info("Agent AI 分析 开始 alarm_id=%s", alarm_id)

            for iteration in range(max_iterations):
                completion = await self._client.chat.completions.create(
                    model=self._model,
                    messages=messages,
                    tools=TOOLS_DEFINITION,
                )
                choice = completion.choices[0]
                assistant_msg = choice.message

                if assistant_msg.tool_calls:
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
                        parsed_args = self._safe_parse_args(tc.function.arguments)
                        tool_result = await self._execute_tool(
                            tc.function.name, parsed_args
                        )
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

                    logger.info("Agent AI 分析 工具调用轮次 %d alarm_id=%s", iteration + 1, alarm_id)
                    continue
                else:
                    result = self._extract_json(assistant_msg.content)

                    action = result.get("suggested_action", "confirm")
                    if action not in ("confirm", "ignore", "escalate"):
                        action = "confirm"

                    try:
                        confidence = float(result.get("confidence", 0.5))
                    except (TypeError, ValueError):
                        confidence = 0.5
                    confidence = max(0.0, min(1.0, confidence))

                    ai_steps = result.get("reasoning_steps", [])
                    if not isinstance(ai_steps, list):
                        ai_steps = []

                    reasoning = result.get("final_reasoning") or result.get("reasoning", "AI 分析完成")

                    reasoning_steps = self._build_reasoning_steps(
                        data, collected_tool_calls, reasoning, ai_steps
                    )

                    logger.info(
                        "Agent AI 分析 成功 alarm_id=%s action=%s confidence=%.2f tools=%d",
                        alarm_id, action, confidence, len(collected_tool_calls)
                    )

                    return AgentDecision(
                        alarm_id=alarm_id,
                        source="ai",
                        action=action,
                        confidence=confidence,
                        reasoning=reasoning,
                        tool_calls=collected_tool_calls,
                        reasoning_steps=reasoning_steps,
                    )

            logger.warning("Agent AI 分析 达到最大轮次 alarm_id=%s", alarm_id)
            return AgentDecision(
                alarm_id=alarm_id,
                source="ai",
                action="confirm",
                confidence=0.3,
                reasoning="分析轮次已达上限，建议人工审核",
                tool_calls=collected_tool_calls,
                reasoning_steps=self._build_reasoning_steps(
                    data, collected_tool_calls, "分析轮次已达上限，建议人工审核", []
                ),
            )

        except Exception as e:
            logger.error("Agent AI 分析 失败 alarm_id=%s error=%s", alarm_id, str(e))
            return AgentDecision(
                alarm_id=alarm_id,
                source="ai",
                action="confirm",
                confidence=0.3,
                reasoning=f"AI 分析异常：{str(e)[:100]}，建议人工审核",
                tool_calls=collected_tool_calls,
            )

    def _safe_parse_args(self, arguments: str) -> Dict[str, Any]:
        """Safely parse tool call arguments, always returning a dict."""
        try:
            parsed = json.loads(arguments)
            if isinstance(parsed, dict):
                return parsed
            return {}
        except (json.JSONDecodeError, TypeError):
            return {}

    def _extract_json(self, text: str) -> Dict[str, Any]:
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

    def _build_reasoning_steps(
        self,
        data: Dict[str, Any],
        collected_tool_calls: List[Dict[str, Any]],
        reasoning: str,
        ai_steps: List[Any],
    ) -> List[Dict[str, str]]:
        """Build a reasoning chain from the actual execution trace.

        Reliable regardless of whether the model returns reasoning_steps,
        because the execution trace (input data + tool calls) is captured
        directly by the engine.
        """
        steps: List[Dict[str, str]] = []

        confidence = data.get("confidence", 0)
        try:
            confidence_pct = f"{float(confidence) * 100:.0f}%"
        except (TypeError, ValueError):
            confidence_pct = "—"
        steps.append({
            "title": "告警接收",
            "content": (
                f"{data.get('alarm_level', '未知')}级别告警，检测置信度 {confidence_pct}，"
                f"设备 {data.get('device_name', '—')}（{data.get('install_position', '—')}）"
            ),
        })

        for tc in collected_tool_calls:
            args_str = json.dumps(tc.get("args", {}), ensure_ascii=False)
            if len(args_str) > 80:
                args_str = args_str[:80] + "..."
            steps.append({
                "title": f"工具调用：{tc.get('name', 'unknown')}",
                "content": f"参数 {args_str}",
            })

        if isinstance(ai_steps, list):
            for s in ai_steps:
                if isinstance(s, dict) and s.get("title") and s.get("content"):
                    steps.append({"title": str(s["title"]), "content": str(s["content"])})

        steps.append({"title": "分析结论", "content": reasoning})
        return steps

    async def _execute_tool(self, name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        """Execute a tool call with already-parsed dict args."""
        try:
            return await self._tool_executor(name, args)
        except Exception as e:
            logger.error("Tool execution error [%s]: %s", name, str(e))
            return {"status": "error", "message": str(e)[:200]}

    async def analyze(self, data: Dict[str, Any]) -> AgentDecision:
        """Main entry point: try rules first, then AI if rules don't match."""
        rule_result = self.rules_analyze(data)
        if rule_result:
            logger.info("Agent 规则命中 alarm_id=%s action=%s",
                       rule_result.alarm_id, rule_result.action)
            return rule_result

        logger.info("Agent 规则未命中，调用 AI 分析 alarm_id=%s", data.get("alarm_id"))
        return await self.ai_analyze(data)


agent_engine: Optional[AgentEngine] = None
