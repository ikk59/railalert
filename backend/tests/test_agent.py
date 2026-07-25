"""Unit tests for Agent engine with tool calling and reasoning chain."""
import json
import pytest
from unittest.mock import AsyncMock, MagicMock

from domain.agent import AgentEngine, AgentDecision


VALID_EVENT = {
    "device_id": "rail_cam_01",
    "device_name": "鲁班猫-01",
    "alarm_id": "alarm_001",
    "alarm_level": "重要告警",
    "confidence": 0.75,
    "foreign_body_type": "落石",
}


class TestAgentDecision:
    def test_decision_to_dict_basic(self):
        d = AgentDecision(
            alarm_id="a1", source="rule", action="confirm",
            confidence=0.9, reasoning="test"
        )
        result = d.to_dict()
        assert result["alarm_id"] == "a1"
        assert result["tool_calls"] == []
        assert result["reasoning_steps"] == []

    def test_decision_to_dict_with_tools(self):
        d = AgentDecision(
            alarm_id="a1", source="ai", action="escalate",
            confidence=0.6, reasoning="complex",
            tool_calls=[{"name": "search_knowledge", "args": {"query": "落石"}, "result": {"items": []}}],
            reasoning_steps=[{"title": "Step 1", "content": "Analyzed data"}],
        )
        result = d.to_dict()
        assert len(result["tool_calls"]) == 1
        assert result["tool_calls"][0]["name"] == "search_knowledge"
        assert len(result["reasoning_steps"]) == 1


class TestAgentEngineRules:
    def test_low_confidence_ignore(self):
        engine = AgentEngine()
        data = {**VALID_EVENT, "confidence": 0.1}
        result = engine.rules_analyze(data)
        assert result is not None
        assert result.action == "ignore"
        assert result.source == "rule"

    def test_high_confidence_general_confirm(self):
        engine = AgentEngine()
        data = {**VALID_EVENT, "alarm_level": "一般告警", "confidence": 0.98}
        result = engine.rules_analyze(data)
        assert result is not None
        assert result.action == "confirm"
        assert result.source == "rule"

    def test_rules_no_match(self):
        engine = AgentEngine()
        result = engine.rules_analyze(VALID_EVENT)
        assert result is None


class TestAgentEngineAI:
    @pytest.mark.asyncio
    async def test_ai_analyze_no_client(self):
        engine = AgentEngine(client=None)
        result = await engine.ai_analyze(VALID_EVENT)
        assert result.action == "escalate"
        assert result.confidence == 0.5
        assert "未配置" in result.reasoning

    @pytest.mark.asyncio
    async def test_ai_analyze_direct_response(self):
        mock_client = MagicMock()
        response_json = json.dumps({
            "suggested_action": "confirm",
            "confidence": 0.8,
            "reasoning_steps": [
                {"title": "分析告警数据", "content": "置信度 0.75，类型为落石"},
            ],
            "final_reasoning": "落石侵入轨道，建议确认并派人清理",
        })
        fake_message = MagicMock(content=response_json, tool_calls=None)
        fake_choice = MagicMock(message=fake_message)
        mock_client.chat.completions.create = AsyncMock(
            return_value=MagicMock(choices=[fake_choice])
        )

        engine = AgentEngine(client=mock_client)
        result = await engine.ai_analyze(VALID_EVENT)

        assert result.action == "confirm"
        assert result.confidence == 0.8
        assert result.source == "ai"
        assert result.reasoning == "落石侵入轨道，建议确认并派人清理"
        assert result.tool_calls == []
        assert result.reasoning_steps[0]["title"] == "告警接收"
        assert result.reasoning_steps[-1]["title"] == "分析结论"
        assert result.reasoning_steps[-1]["content"] == "落石侵入轨道，建议确认并派人清理"
        assert any(s["title"] == "分析告警数据" for s in result.reasoning_steps)

    @pytest.mark.asyncio
    async def test_ai_analyze_with_tool_call(self):
        mock_client = MagicMock()

        tool_call = MagicMock()
        tool_call.id = "tc_001"
        tool_call.function.name = "search_knowledge"
        tool_call.function.arguments = json.dumps({"query": "落石"})

        first_message = MagicMock(content="", tool_calls=[tool_call])
        first_choice = MagicMock(message=first_message)

        response_json = json.dumps({
            "suggested_action": "escalate",
            "confidence": 0.7,
            "reasoning_steps": [
                {"title": "搜索知识库", "content": "查找类似落石案例"},
                {"title": "综合判断", "content": "根据历史案例，建议升级处理"},
            ],
            "final_reasoning": "历史案例显示落石可能引发二次灾害",
        })
        second_message = MagicMock(content=response_json, tool_calls=None)
        second_choice = MagicMock(message=second_message)

        mock_client.chat.completions.create = AsyncMock(
            side_effect=[
                MagicMock(choices=[first_choice]),
                MagicMock(choices=[second_choice]),
            ]
        )

        async def mock_tool_executor(name, args):
            return {"status": "ok", "items": [{"text": "落石案例", "score": 0.9}]}

        engine = AgentEngine(client=mock_client)
        engine.set_tool_executor(mock_tool_executor)
        result = await engine.ai_analyze(VALID_EVENT)

        assert result.action == "escalate"
        assert len(result.tool_calls) == 1
        assert result.tool_calls[0]["name"] == "search_knowledge"
        assert result.reasoning_steps[0]["title"] == "告警接收"
        assert result.reasoning_steps[1]["title"] == "工具调用：search_knowledge"
        assert result.reasoning_steps[-1]["title"] == "分析结论"
        assert result.reasoning_steps[-1]["content"] == "历史案例显示落石可能引发二次灾害"

    @pytest.mark.asyncio
    async def test_ai_analyze_non_dict_tool_args(self):
        mock_client = MagicMock()

        tool_call = MagicMock()
        tool_call.id = "tc_bad"
        tool_call.function.name = "search_knowledge"
        tool_call.function.arguments = json.dumps(["落石"])

        first_message = MagicMock(content="", tool_calls=[tool_call])
        first_choice = MagicMock(message=first_message)

        response_json = json.dumps({
            "suggested_action": "confirm",
            "confidence": 0.6,
            "final_reasoning": "分析完成",
        })
        second_message = MagicMock(content=response_json, tool_calls=None)
        second_choice = MagicMock(message=second_message)

        mock_client.chat.completions.create = AsyncMock(
            side_effect=[
                MagicMock(choices=[first_choice]),
                MagicMock(choices=[second_choice]),
            ]
        )

        received_args = {}

        async def mock_tool_executor(name, args):
            received_args["args"] = args
            return {"status": "ok"}

        engine = AgentEngine(client=mock_client)
        engine.set_tool_executor(mock_tool_executor)
        result = await engine.ai_analyze(VALID_EVENT)

        assert result.action == "confirm"
        assert result.confidence == 0.6
        assert received_args["args"] == {}
        assert len(result.tool_calls) == 1
        assert "异常" not in result.reasoning

    @pytest.mark.asyncio
    async def test_ai_analyze_exception_returns_fallback(self):
        mock_client = MagicMock()
        mock_client.chat.completions.create = AsyncMock(side_effect=RuntimeError("API error"))

        engine = AgentEngine(client=mock_client)
        result = await engine.ai_analyze(VALID_EVENT)

        assert result.action == "escalate"
        assert result.confidence == 0.3
        assert "异常" in result.reasoning

    @pytest.mark.asyncio
    async def test_analyze_rules_first(self):
        mock_client = MagicMock()
        engine = AgentEngine(client=mock_client)

        data = {**VALID_EVENT, "confidence": 0.1}
        result = await engine.analyze(data)

        assert result.source == "rule"
        assert result.action == "ignore"
        mock_client.chat.completions.create.assert_not_called()


class TestAgentDecisionPersistence:
    def test_save_with_tool_calls(self, db_module):
        decision = {
            "id": "dec_001",
            "alarm_id": "alarm_001",
            "source": "ai",
            "action": "confirm",
            "confidence": 0.8,
            "reasoning": "test reasoning",
            "tool_calls": [{"name": "search_knowledge", "args": {"query": "test"}, "result": {}}],
            "reasoning_steps": [{"title": "Step 1", "content": "Content"}],
            "created_at": "2024-01-01T00:00:00",
        }
        db_module.save_agent_decision(decision)

        results = db_module.get_decisions_by_alarm("alarm_001")
        assert len(results) == 1
        assert results[0]["tool_calls"] == [{"name": "search_knowledge", "args": {"query": "test"}, "result": {}}]
        assert results[0]["reasoning_steps"] == [{"title": "Step 1", "content": "Content"}]

    def test_save_empty_tools(self, db_module):
        decision = {
            "id": "dec_002",
            "alarm_id": "alarm_002",
            "source": "rule",
            "action": "ignore",
            "confidence": 0.9,
            "reasoning": "low confidence",
            "created_at": "2024-01-01T00:00:00",
        }
        db_module.save_agent_decision(decision)

        results = db_module.get_decisions_by_alarm("alarm_002")
        assert len(results) == 1
        assert results[0]["tool_calls"] == []
        assert results[0]["reasoning_steps"] == []


# ---------- B4 regression: demo distribution alignment ----------

class TestDemoDistributionAlignment:
    def test_rule_hit_rate_above_threshold(self):
        """Demo 数据生成器应让规则引擎命中 >10% 的告警（"规则优先"叙事可演示）。"""
        from domain.demo_mode import generate_event
        engine = AgentEngine()
        counter = [0]
        rule_hits = 0
        n = 300
        for _ in range(n):
            event = generate_event(counter)
            if engine.rules_analyze(event) is not None:
                rule_hits += 1
        hit_rate = rule_hits / n
        assert hit_rate > 0.10, f"rule hit rate {hit_rate:.1%} < 10%"
