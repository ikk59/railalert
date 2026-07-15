"""Agent engine for automated alert analysis and decision-making."""
import json
import logging
from typing import Any, Dict, Optional

from openai import AsyncOpenAI

logger = logging.getLogger(__name__)

AGENT_PROMPT = (
    "你是铁路轨道监测系统的智能告警分析 Agent。\n"
    "根据以下告警数据，给出你的处置建议。\n\n"
    "告警数据：\n{event_json}\n\n"
    "请严格以 JSON 格式返回，不要包含任何其他内容：\n"
    "{{\n"
    '  "suggested_action": "confirm" 或 "ignore" 或 "escalate",\n'
    '  "confidence": 0.0到1.0之间的数字,\n'
    '  "reasoning": "你的分析理由（简短中文）",\n'
    '  "risk_level": "high" 或 "medium" 或 "low"\n'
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
    ):
        self.alarm_id = alarm_id
        self.source = source
        self.action = action
        self.confidence = confidence
        self.reasoning = reasoning

    def to_dict(self) -> Dict[str, Any]:
        return {
            "alarm_id": self.alarm_id,
            "source": self.source,
            "action": self.action,
            "confidence": self.confidence,
            "reasoning": self.reasoning,
        }


class AgentEngine:
    """Agent engine that combines rule-based and AI-based analysis."""

    def __init__(self, client: Optional[AsyncOpenAI] = None, model: str = "qwen-plus"):
        self._client = client
        self._model = model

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
        """AI-based analysis using LLM."""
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

        try:
            logger.info("Agent AI 分析 正在调用 AI 服务 alarm_id=%s", alarm_id)
            completion = await self._client.chat.completions.create(
                model=self._model,
                messages=[{"role": "user", "content": prompt}],
                response_format={"type": "json_object"},
            )
            result_text = completion.choices[0].message.content
            result = json.loads(result_text)

            action = result.get("suggested_action", "confirm")
            if action not in ("confirm", "ignore", "escalate"):
                action = "confirm"

            confidence = float(result.get("confidence", 0.5))
            confidence = max(0.0, min(1.0, confidence))

            reasoning = result.get("reasoning", "AI 分析完成")

            logger.info("Agent AI 分析 成功 alarm_id=%s action=%s confidence=%.2f", 
                       alarm_id, action, confidence)

            return AgentDecision(
                alarm_id=alarm_id,
                source="ai",
                action=action,
                confidence=confidence,
                reasoning=reasoning,
            )

        except Exception as e:
            logger.error("Agent AI 分析 失败 alarm_id=%s error=%s", alarm_id, str(e))
            return AgentDecision(
                alarm_id=alarm_id,
                source="ai",
                action="confirm",
                confidence=0.3,
                reasoning=f"AI 分析异常：{str(e)[:100]}，建议人工审核",
            )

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
