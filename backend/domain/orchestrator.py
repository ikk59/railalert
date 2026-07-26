"""Multi-Agent Orchestrator: 4-agent pipeline for alert analysis.

Perception → Knowledge → Risk → Decision

Perception/Knowledge: pure rules + tools (no LLM)
Risk/Decision: 1 LLM call each
"""
import json
import logging
import time
from dataclasses import dataclass, field, asdict
from datetime import datetime
from typing import Any, Callable, Coroutine, Dict, List, Optional, Tuple

from openai import AsyncOpenAI

from domain.tool_executor import TOOLS_DEFINITION, execute_tool, safe_parse_args

logger = logging.getLogger(__name__)


@dataclass
class SubDecision:
    agent_id: str
    agent_name: str
    output: Dict[str, Any] = field(default_factory=dict)
    tool_calls: List[Dict[str, Any]] = field(default_factory=list)
    reasoning_steps: List[Dict[str, str]] = field(default_factory=list)
    timestamp: str = ""
    duration_ms: int = 0
    status: str = "success"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class AgentSpec:
    id: str
    name: str
    color: str
    description: str
    uses_llm: bool
    tool_names: List[str]
    system_prompt: str = ""
    max_iterations: int = 3


RISK_PROMPT = (
    "你是铁路轨道监测系统的**风险评估专家**。\n\n"
    "## 任务\n"
    "基于感知Agent的数据校验结果、知识Agent的检索匹配，以及原始告警数据，"
    "进行多维度风险评估。\n\n"
    "## 评估维度\n"
    "1. **数据可信度**：感知Agent的data_quality_score和validated结果\n"
    "2. **知识匹配度**：知识库是否有类似案例、规章依据\n"
    "3. **告警严重性**：告警级别 × 置信度 × 异物类型危险性\n"
    "4. **趋势风险**：该设备/区段是否频繁告警\n\n"
    "## 可用工具\n"
    "- get_trend_data: 查询告警趋势（7d/30d）\n"
    "- get_device_status: 查询设备状态\n\n"
    "## 告警数据\n{event_json}\n\n"
    "## 感知Agent输出\n{perception_json}\n\n"
    "## 知识Agent输出\n{knowledge_json}\n\n"
    "## 输出要求\n"
    "请先调用必要工具，然后以JSON格式返回：\n"
    "{{\n"
    '  "risk_level": "high" 或 "medium" 或 "low",\n'
    '  "factors": [\n'
    '    {{"name": "因素名", "level": "high/medium/low", "detail": "说明"}}\n'
    "  ],\n"
    '  "reasoning": "综合风险评估结论"\n'
    "}}\n"
)

DECISION_PROMPT = (
    "你是铁路轨道监测系统的**最终决策Agent**。\n\n"
    "## 任务\n"
    "基于前序3个Agent的输出，做出最终处置决策。\n\n"
    "## 决策选项\n"
    "- **confirm**：告警真实，需要处置\n"
    "- **ignore**：误报，可忽略\n"
    "- **escalate**：信息不足，需人工审核\n\n"
    "## 告警数据\n{event_json}\n\n"
    "## 感知Agent输出\n{perception_json}\n\n"
    "## 知识Agent输出\n{knowledge_json}\n\n"
    "## 风险Agent输出\n{risk_json}\n\n"
    "## 输出要求\n"
    "以JSON格式返回：\n"
    "{{\n"
    '  "suggested_action": "confirm" 或 "ignore" 或 "escalate",\n'
    '  "confidence": 0.0到1.0之间的数字,\n'
    '  "reasoning_steps": [\n'
    '    {{"title": "步骤标题", "content": "具体说明"}}\n'
    "  ],\n"
    '  "final_reasoning": "综合结论（引用具体数据）"\n'
    "}}\n"
)


AGENT_REGISTRY: Dict[str, AgentSpec] = {
    "perception": AgentSpec(
        id="perception",
        name="感知Agent",
        color="#06b6d4",
        description="数据校验、置信度评分、环境异常检测",
        uses_llm=False,
        tool_names=[],
    ),
    "knowledge": AgentSpec(
        id="knowledge",
        name="知识Agent",
        color="#a78bfa",
        description="RAG检索规范、案例匹配、设备档案查询",
        uses_llm=False,
        tool_names=["search_knowledge"],
    ),
    "risk": AgentSpec(
        id="risk",
        name="风险Agent",
        color="#f59e0b",
        description="多维度风险评估、趋势分析、影响范围判定",
        uses_llm=True,
        tool_names=["get_trend_data", "get_device_status"],
        system_prompt=RISK_PROMPT,
        max_iterations=2,
    ),
    "decision": AgentSpec(
        id="decision",
        name="决策Agent",
        color="#10b981",
        description="处置方案生成、巡检调度建议",
        uses_llm=True,
        tool_names=[],
        system_prompt=DECISION_PROMPT,
        max_iterations=1,
    ),
}

PIPELINE_ORDER = ["perception", "knowledge", "risk", "decision"]

CONFIDENCE_RANGES = {
    "紧急告警": (0.78, 0.99),
    "重要告警": (0.40, 0.92),
    "一般告警": (0.05, 0.97),
}


class SpecialistAgent:
    """Executes a single agent's logic based on its spec."""

    def __init__(
        self,
        spec: AgentSpec,
        client: Optional[AsyncOpenAI] = None,
        model: str = "qwen-turbo",
        tool_executor=None,
    ):
        self.spec = spec
        self._client = client
        self._model = model
        self._tool_executor = tool_executor or execute_tool

    async def execute(
        self, data: Dict[str, Any], context: Dict[str, Any]
    ) -> SubDecision:
        t0 = time.monotonic()
        ts = datetime.now().isoformat()

        try:
            if self.spec.id == "perception":
                output, steps, tools = self._run_perception(data)
            elif self.spec.id == "knowledge":
                output, steps, tools = await self._run_knowledge(data, context)
            elif self.spec.id == "risk":
                output, steps, tools = await self._run_llm_agent(data, context)
            elif self.spec.id == "decision":
                output, steps, tools = await self._run_llm_agent(data, context)
            else:
                output, steps, tools = {"error": f"unknown agent: {self.spec.id}"}, [], []

            duration = int((time.monotonic() - t0) * 1000)
            return SubDecision(
                agent_id=self.spec.id,
                agent_name=self.spec.name,
                output=output,
                tool_calls=tools,
                reasoning_steps=steps,
                timestamp=ts,
                duration_ms=duration,
                status="success",
            )
        except Exception as e:
            duration = int((time.monotonic() - t0) * 1000)
            logger.error("Agent %s 执行失败: %s", self.spec.id, str(e))
            return SubDecision(
                agent_id=self.spec.id,
                agent_name=self.spec.name,
                output={"error": str(e)[:200]},
                timestamp=ts,
                duration_ms=duration,
                status="failed",
            )

    def _run_perception(
        self, data: Dict[str, Any]
    ) -> Tuple[Dict, List[Dict], List[Dict]]:
        issues: List[str] = []
        confidence = data.get("confidence", 0)
        alarm_level = data.get("alarm_level", "")

        try:
            conf_f = float(confidence)
        except (TypeError, ValueError):
            conf_f = 0.0
            issues.append("置信度字段缺失或非法")

        if conf_f < 0 or conf_f > 1:
            issues.append(f"置信度 {conf_f:.2f} 超出 [0,1] 范围")

        expected = CONFIDENCE_RANGES.get(alarm_level)
        if expected and not (expected[0] <= conf_f <= expected[1]):
            issues.append(
                f"置信度 {conf_f:.2f} 不在 {alarm_level} 预期区间 ({expected[0]}, {expected[1]})"
            )

        if not data.get("device_id"):
            issues.append("设备ID缺失")
        if not data.get("device_name"):
            issues.append("设备名称缺失")

        required_fields = [
            "alarm_id", "alarm_level", "confidence",
            "device_id", "foreign_body_type",
        ]
        present = sum(1 for f in required_fields if data.get(f))
        quality = round(present / len(required_fields), 2)

        validated = len(issues) == 0 and quality >= 0.8

        output = {
            "validated": validated,
            "data_quality_score": quality,
            "issues": issues,
            "validated_confidence": conf_f if validated else round(conf_f * 0.9, 3),
        }

        steps = [
            {
                "title": "数据校验",
                "content": (
                    f"质量分 {quality}，置信度 {conf_f:.2f}，"
                    f"{'无异常' if validated else '发现 ' + str(len(issues)) + ' 项问题'}"
                ),
                "agent_id": "perception",
                "agent_name": "感知Agent",
            }
        ]
        for issue in issues:
            steps.append({
                "title": "异常检测",
                "content": issue,
                "agent_id": "perception",
                "agent_name": "感知Agent",
            })

        return output, steps, []

    async def _run_knowledge(
        self, data: Dict[str, Any], context: Dict[str, Any]
    ) -> Tuple[Dict, List[Dict], List[Dict]]:
        fb_type = data.get("foreign_body_type", "")
        alarm_level = data.get("alarm_level", "")
        section = data.get("rail_section", "")
        query_parts = [p for p in [fb_type, alarm_level, section] if p]
        query = " ".join(query_parts) if query_parts else "轨道异物"

        tool_calls: List[Dict] = []
        try:
            result = await self._tool_executor("search_knowledge", {"query": query})
            tool_calls.append({
                "name": "search_knowledge",
                "args": {"query": query},
                "result": result,
            })
        except Exception as e:
            result = {"status": "error", "message": str(e)[:200]}
            tool_calls.append({
                "name": "search_knowledge",
                "args": {"query": query},
                "result": result,
            })

        items = result.get("items", []) if isinstance(result, dict) else []
        cited_ids = [
            item.get("source") for item in items
            if isinstance(item, dict) and item.get("source")
        ]

        match_summary = f"检索到 {len(items)} 条相关知识"
        if items:
            top = items[0]
            match_summary += f"，最相关：{top.get('text', '')[:60]}"

        output = {
            "matches": items,
            "cited_ids": cited_ids,
            "summary": match_summary,
        }

        steps = [
            {
                "title": "知识检索",
                "content": f"查询「{query}」→ {match_summary}",
                "agent_id": "knowledge",
                "agent_name": "知识Agent",
            }
        ]

        return output, steps, tool_calls

    async def _run_llm_agent(
        self, data: Dict[str, Any], context: Dict[str, Any]
    ) -> Tuple[Dict, List[Dict], List[Dict]]:
        if not self._client:
            fallback = self._fallback_output()
            steps = [{
                "title": f"{self.spec.name}降级",
                "content": "AI 客户端未配置，使用默认输出",
                "agent_id": self.spec.id,
                "agent_name": self.spec.name,
            }]
            return fallback, steps, []

        perception_out = context.get("perception", {})
        knowledge_out = context.get("knowledge", {})
        risk_out = context.get("risk", {})

        prompt = self.spec.system_prompt.format(
            event_json=json.dumps(data, ensure_ascii=False, indent=2),
            perception_json=json.dumps(perception_out, ensure_ascii=False, indent=2),
            knowledge_json=json.dumps(
                {k: v for k, v in knowledge_out.items() if k != "matches"},
                ensure_ascii=False, indent=2,
            ),
            risk_json=json.dumps(risk_out, ensure_ascii=False, indent=2),
        )

        available_tools = [
            t for t in TOOLS_DEFINITION
            if t["function"]["name"] in self.spec.tool_names
        ]

        messages: List[Dict[str, Any]] = [{"role": "user", "content": prompt}]
        collected_tools: List[Dict] = []

        for iteration in range(self.spec.max_iterations):
            create_kwargs: Dict[str, Any] = {
                "model": self._model,
                "messages": messages,
            }
            if available_tools:
                create_kwargs["tools"] = available_tools

            completion = await self._client.chat.completions.create(**create_kwargs)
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
                    parsed_args = safe_parse_args(tc.function.arguments)
                    try:
                        tool_result = await self._tool_executor(tc.function.name, parsed_args)
                    except Exception as e:
                        tool_result = {"status": "error", "message": str(e)[:200]}
                    collected_tools.append({
                        "name": tc.function.name,
                        "args": parsed_args,
                        "result": tool_result,
                    })
                    messages.append({
                        "role": "tool",
                        "content": json.dumps(tool_result, ensure_ascii=False),
                        "tool_call_id": tc.id,
                    })
                continue
            else:
                result = self._extract_json(assistant_msg.content)
                steps = self._build_steps(result, collected_tools)
                return result, steps, collected_tools

        fallback = self._fallback_output()
        steps = [{
            "title": f"{self.spec.name}超时",
            "content": "分析轮次已达上限，使用默认输出",
            "agent_id": self.spec.id,
            "agent_name": self.spec.name,
        }]
        return fallback, steps, collected_tools

    def _fallback_output(self) -> Dict[str, Any]:
        if self.spec.id == "risk":
            return {"risk_level": "medium", "factors": [], "reasoning": "风险评估降级"}
        return {
            "suggested_action": "escalate",
            "confidence": 0.3,
            "reasoning_steps": [],
            "final_reasoning": "决策Agent降级，需人工审核",
        }

    def _extract_json(self, text: str) -> Dict[str, Any]:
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

    def _build_steps(
        self, result: Dict[str, Any], collected_tools: List[Dict]
    ) -> List[Dict[str, str]]:
        steps: List[Dict[str, str]] = []

        for tc in collected_tools:
            args_str = json.dumps(tc.get("args", {}), ensure_ascii=False)
            if len(args_str) > 80:
                args_str = args_str[:80] + "..."
            steps.append({
                "title": f"工具调用：{tc.get('name', 'unknown')}",
                "content": f"参数 {args_str}",
                "agent_id": self.spec.id,
                "agent_name": self.spec.name,
            })

        ai_steps = result.get("reasoning_steps", [])
        if isinstance(ai_steps, list):
            for s in ai_steps:
                if isinstance(s, dict) and s.get("title") and s.get("content"):
                    steps.append({
                        "title": str(s["title"]),
                        "content": str(s["content"]),
                        "agent_id": self.spec.id,
                        "agent_name": self.spec.name,
                    })

        reasoning = result.get("reasoning") or result.get("final_reasoning", "")
        if reasoning:
            steps.append({
                "title": f"{self.spec.name}结论",
                "content": str(reasoning),
                "agent_id": self.spec.id,
                "agent_name": self.spec.name,
            })

        return steps


ProgressCallback = Callable[[SubDecision], Coroutine[Any, Any, None]]


class AgentOrchestrator:
    """Orchestrates 4 agents in sequence: perception → knowledge → risk → decision."""

    def __init__(
        self,
        client: Optional[AsyncOpenAI] = None,
        model: str = "qwen-turbo",
        tool_executor=None,
    ):
        self._agents: Dict[str, SpecialistAgent] = {}
        for agent_id in PIPELINE_ORDER:
            spec = AGENT_REGISTRY[agent_id]
            self._agents[agent_id] = SpecialistAgent(
                spec=spec,
                client=client,
                model=model,
                tool_executor=tool_executor,
            )

    async def run(
        self,
        data: Dict[str, Any],
        on_progress: Optional[ProgressCallback] = None,
    ) -> Tuple[Dict[str, Any], List[SubDecision]]:
        context: Dict[str, Any] = {}
        sub_decisions: List[SubDecision] = []

        for agent_id in PIPELINE_ORDER:
            agent = self._agents[agent_id]
            sub = await agent.execute(data, context)
            sub_decisions.append(sub)
            context[agent_id] = sub.output

            if on_progress and sub.status == "success":
                try:
                    await on_progress(sub)
                except Exception as e:
                    logger.warning("on_progress 回调失败: %s", str(e))

        final = self._aggregate(data, sub_decisions)
        return final, sub_decisions

    def _aggregate(
        self, data: Dict[str, Any], sub_decisions: List[SubDecision]
    ) -> Dict[str, Any]:
        decision_out: Dict[str, Any] = {}
        for sd in sub_decisions:
            if sd.agent_id == "decision" and sd.status == "success":
                decision_out = sd.output
                break

        if not decision_out:
            decision_out = {
                "suggested_action": "escalate",
                "confidence": 0.3,
                "final_reasoning": "决策Agent未能产出结果，需人工审核",
            }

        action = decision_out.get("suggested_action", "escalate")
        if action not in ("confirm", "ignore", "escalate"):
            action = "escalate"

        try:
            confidence = float(decision_out.get("confidence", 0.5))
        except (TypeError, ValueError):
            confidence = 0.5
        confidence = max(0.0, min(1.0, confidence))

        reasoning = (
            decision_out.get("final_reasoning")
            or decision_out.get("reasoning")
            or "多Agent协同分析完成"
        )

        all_tools: List[Dict] = []
        all_steps: List[Dict] = []
        for sd in sub_decisions:
            all_tools.extend(sd.tool_calls)
            all_steps.extend(sd.reasoning_steps)

        return {
            "alarm_id": data.get("alarm_id", "unknown"),
            "source": "orchestrator",
            "action": action,
            "confidence": confidence,
            "reasoning": reasoning,
            "tool_calls": all_tools,
            "reasoning_steps": all_steps,
            "sub_decisions": [sd.to_dict() for sd in sub_decisions],
        }
