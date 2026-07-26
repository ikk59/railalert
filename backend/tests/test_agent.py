"""Unit tests for Agent engine with tool calling and reasoning chain."""
import json
import pytest
from unittest.mock import AsyncMock, MagicMock

from domain.agent import AgentEngine, AgentDecision
from domain.orchestrator import (
    SubDecision,
    SpecialistAgent,
    AgentOrchestrator,
    AGENT_REGISTRY,
    PIPELINE_ORDER,
)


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


# ---------- Multi-Agent Orchestrator Tests ----------


class TestSubDecision:
    def test_subdecision_basic(self):
        sd = SubDecision(
            agent_id="perception",
            agent_name="感知Agent",
            output={"validated": True},
            duration_ms=5,
        )
        d = sd.to_dict()
        assert d["agent_id"] == "perception"
        assert d["agent_name"] == "感知Agent"
        assert d["output"]["validated"] is True
        assert d["duration_ms"] == 5
        assert d["status"] == "success"
        assert d["tool_calls"] == []

    def test_subdecision_with_tools(self):
        sd = SubDecision(
            agent_id="knowledge",
            agent_name="知识Agent",
            tool_calls=[{"name": "search_knowledge", "args": {"query": "test"}, "result": {}}],
            reasoning_steps=[{"title": "Step", "content": "Desc", "agent_id": "knowledge", "agent_name": "知识Agent"}],
            status="success",
        )
        d = sd.to_dict()
        assert len(d["tool_calls"]) == 1
        assert len(d["reasoning_steps"]) == 1
        assert d["reasoning_steps"][0]["agent_id"] == "knowledge"


class TestPerceptionAgent:
    def test_valid_alarm(self):
        spec = AGENT_REGISTRY["perception"]
        agent = SpecialistAgent(spec=spec)
        data = {
            "alarm_id": "a1",
            "alarm_level": "重要告警",
            "confidence": 0.75,
            "device_id": "DEV-001",
            "device_name": "设备1",
            "foreign_body_type": "落石",
        }
        import asyncio
        sub = asyncio.get_event_loop().run_until_complete(agent.execute(data, {}))
        assert sub.status == "success"
        assert sub.output["validated"] is True
        assert sub.output["data_quality_score"] == 1.0
        assert sub.output["issues"] == []
        assert len(sub.reasoning_steps) >= 1
        assert sub.reasoning_steps[0]["agent_id"] == "perception"

    def test_invalid_confidence(self):
        spec = AGENT_REGISTRY["perception"]
        agent = SpecialistAgent(spec=spec)
        data = {
            "alarm_id": "a2",
            "alarm_level": "紧急告警",
            "confidence": 0.3,
            "device_id": "DEV-001",
            "device_name": "设备1",
            "foreign_body_type": "落石",
        }
        import asyncio
        sub = asyncio.get_event_loop().run_until_complete(agent.execute(data, {}))
        assert sub.status == "success"
        assert sub.output["validated"] is False
        assert len(sub.output["issues"]) > 0

    def test_missing_fields(self):
        spec = AGENT_REGISTRY["perception"]
        agent = SpecialistAgent(spec=spec)
        data = {"alarm_id": "a3", "confidence": 0.5}
        import asyncio
        sub = asyncio.get_event_loop().run_until_complete(agent.execute(data, {}))
        assert sub.output["data_quality_score"] < 1.0
        assert len(sub.output["issues"]) > 0


class TestKnowledgeAgent:
    @pytest.mark.asyncio
    async def test_knowledge_search(self):
        spec = AGENT_REGISTRY["knowledge"]

        async def mock_tool(name, args):
            return {"status": "ok", "items": [
                {"text": "落石案例", "score": 0.9, "source": "K001"},
            ]}

        agent = SpecialistAgent(spec=spec, tool_executor=mock_tool)
        data = {
            "alarm_id": "a1",
            "foreign_body_type": "落石",
            "alarm_level": "重要告警",
            "rail_section": "K100+500",
        }
        sub = await agent.execute(data, {})
        assert sub.status == "success"
        assert len(sub.tool_calls) == 1
        assert sub.tool_calls[0]["name"] == "search_knowledge"
        assert len(sub.output["matches"]) == 1
        assert "K001" in sub.output["cited_ids"]
        assert sub.reasoning_steps[0]["agent_id"] == "knowledge"

    @pytest.mark.asyncio
    async def test_knowledge_tool_error(self):
        spec = AGENT_REGISTRY["knowledge"]

        async def mock_tool(name, args):
            raise RuntimeError("tool error")

        agent = SpecialistAgent(spec=spec, tool_executor=mock_tool)
        data = {"foreign_body_type": "落石"}
        sub = await agent.execute(data, {})
        assert sub.status == "success"
        assert sub.tool_calls[0]["result"]["status"] == "error"


class TestRiskAgent:
    @pytest.mark.asyncio
    async def test_risk_llm_response(self):
        mock_client = MagicMock()
        response_json = json.dumps({
            "risk_level": "high",
            "factors": [{"name": "数据可信", "level": "high", "detail": "置信度高"}],
            "reasoning": "风险较高",
        })
        fake_msg = MagicMock(content=response_json, tool_calls=None)
        fake_choice = MagicMock(message=fake_msg)
        mock_client.chat.completions.create = AsyncMock(
            return_value=MagicMock(choices=[fake_choice])
        )

        spec = AGENT_REGISTRY["risk"]
        agent = SpecialistAgent(spec=spec, client=mock_client)
        data = {"alarm_id": "a1", "confidence": 0.85}
        context = {"perception": {"validated": True}, "knowledge": {"matches": []}}
        sub = await agent.execute(data, context)
        assert sub.status == "success"
        assert sub.output["risk_level"] == "high"
        assert sub.reasoning_steps[-1]["agent_id"] == "risk"

    @pytest.mark.asyncio
    async def test_risk_no_client_fallback(self):
        spec = AGENT_REGISTRY["risk"]
        agent = SpecialistAgent(spec=spec, client=None)
        data = {"alarm_id": "a1"}
        context = {}
        sub = await agent.execute(data, context)
        assert sub.status == "success"
        assert sub.output["risk_level"] == "medium"
        assert len(sub.reasoning_steps) == 1


class TestDecisionAgent:
    @pytest.mark.asyncio
    async def test_decision_llm_response(self):
        mock_client = MagicMock()
        response_json = json.dumps({
            "suggested_action": "confirm",
            "confidence": 0.85,
            "reasoning_steps": [{"title": "综合", "content": "确认"}],
            "final_reasoning": "建议确认",
        })
        fake_msg = MagicMock(content=response_json, tool_calls=None)
        fake_choice = MagicMock(message=fake_msg)
        mock_client.chat.completions.create = AsyncMock(
            return_value=MagicMock(choices=[fake_choice])
        )

        spec = AGENT_REGISTRY["decision"]
        agent = SpecialistAgent(spec=spec, client=mock_client)
        data = {"alarm_id": "a1"}
        context = {"perception": {}, "knowledge": {}, "risk": {}}
        sub = await agent.execute(data, context)
        assert sub.status == "success"
        assert sub.output["suggested_action"] == "confirm"
        assert sub.output["confidence"] == 0.85


class TestAgentOrchestrator:
    @pytest.mark.asyncio
    async def test_full_pipeline(self):
        mock_client = MagicMock()

        risk_response = json.dumps({
            "risk_level": "medium",
            "factors": [],
            "reasoning": "中等风险",
        })
        decision_response = json.dumps({
            "suggested_action": "confirm",
            "confidence": 0.75,
            "reasoning_steps": [{"title": "判断", "content": "确认"}],
            "final_reasoning": "建议确认处置",
        })

        risk_msg = MagicMock(content=risk_response, tool_calls=None)
        decision_msg = MagicMock(content=decision_response, tool_calls=None)

        call_count = [0]
        async def mock_create(**kwargs):
            call_count[0] += 1
            if call_count[0] == 1:
                return MagicMock(choices=[MagicMock(message=risk_msg)])
            else:
                return MagicMock(choices=[MagicMock(message=decision_msg)])

        mock_client.chat.completions.create = mock_create

        async def mock_tool(name, args):
            return {"status": "ok", "items": []}

        orch = AgentOrchestrator(client=mock_client, tool_executor=mock_tool)
        data = {
            "alarm_id": "test_001",
            "alarm_level": "重要告警",
            "confidence": 0.75,
            "device_id": "DEV-001",
            "device_name": "设备1",
            "foreign_body_type": "落石",
        }

        progress_events = []
        async def on_progress(sub):
            progress_events.append(sub.agent_id)

        final, sub_decisions = await orch.run(data, on_progress=on_progress)

        assert len(sub_decisions) == 4
        assert [sd.agent_id for sd in sub_decisions] == PIPELINE_ORDER
        assert all(sd.status == "success" for sd in sub_decisions)

        assert final["source"] == "orchestrator"
        assert final["action"] == "confirm"
        assert final["confidence"] == 0.75
        assert len(final["sub_decisions"]) == 4

        assert progress_events == ["perception", "knowledge", "risk", "decision"]

    @pytest.mark.asyncio
    async def test_aggregation_fallback(self):
        mock_client = MagicMock()
        mock_client.chat.completions.create = AsyncMock(
            side_effect=RuntimeError("API down")
        )

        async def mock_tool(name, args):
            return {"status": "ok", "items": []}

        orch = AgentOrchestrator(client=mock_client, tool_executor=mock_tool)
        data = {"alarm_id": "test_002", "confidence": 0.5, "alarm_level": "一般告警",
                "device_id": "DEV-001", "device_name": "设备1", "foreign_body_type": "落石"}
        final, subs = await orch.run(data)

        assert final["source"] == "orchestrator"
        assert final["action"] == "escalate"
        assert len(subs) == 4

    @pytest.mark.asyncio
    async def test_reasoning_steps_tagged(self):
        mock_client = MagicMock()
        decision_response = json.dumps({
            "suggested_action": "confirm",
            "confidence": 0.8,
            "reasoning_steps": [],
            "final_reasoning": "确认",
        })
        fake_msg = MagicMock(content=decision_response, tool_calls=None)
        mock_client.chat.completions.create = AsyncMock(
            side_effect=[
                MagicMock(choices=[MagicMock(
                    message=MagicMock(content=json.dumps({"risk_level": "low", "factors": [], "reasoning": "低风险"}), tool_calls=None)
                )]),
                MagicMock(choices=[MagicMock(message=fake_msg)]),
            ]
        )

        async def mock_tool(name, args):
            return {"status": "ok", "items": []}

        orch = AgentOrchestrator(client=mock_client, tool_executor=mock_tool)
        data = {"alarm_id": "t1", "confidence": 0.7, "alarm_level": "重要告警",
                "device_id": "D1", "device_name": "d1", "foreign_body_type": "落石"}
        final, _ = await orch.run(data)

        for step in final["reasoning_steps"]:
            assert "agent_id" in step
            assert "agent_name" in step


class TestAgentEngineOrchestrator:
    @pytest.mark.asyncio
    async def test_analyze_routes_to_orchestrator(self):
        mock_client = MagicMock()
        mock_client.chat.completions.create = AsyncMock(
            side_effect=[
                MagicMock(choices=[MagicMock(
                    message=MagicMock(
                        content=json.dumps({"risk_level": "medium", "factors": [], "reasoning": "ok"}),
                        tool_calls=None,
                    )
                )]),
                MagicMock(choices=[MagicMock(
                    message=MagicMock(
                        content=json.dumps({
                            "suggested_action": "confirm",
                            "confidence": 0.8,
                            "final_reasoning": "确认",
                        }),
                        tool_calls=None,
                    )
                )]),
            ]
        )

        async def mock_tool(name, args):
            return {"status": "ok", "items": []}

        engine = AgentEngine(client=mock_client)
        engine.set_tool_executor(mock_tool)
        data = {
            "alarm_id": "a1",
            "alarm_level": "重要告警",
            "confidence": 0.75,
            "device_id": "DEV-001",
            "device_name": "设备1",
            "foreign_body_type": "落石",
        }
        result = await engine.analyze(data)
        assert result.source == "orchestrator"
        assert result.action == "confirm"
        assert len(result.sub_decisions) == 4

    @pytest.mark.asyncio
    async def test_analyze_rule_shortcut_bypasses_orchestrator(self):
        mock_client = MagicMock()
        engine = AgentEngine(client=mock_client)

        data = {**VALID_EVENT, "confidence": 0.1}
        result = await engine.analyze(data)
        assert result.source == "rule"
        assert result.action == "ignore"
        assert result.sub_decisions == []
        mock_client.chat.completions.create.assert_not_called()


class TestDBMigrationV2:
    def test_agent_id_and_sub_decisions_columns(self, db_module):
        decision = {
            "id": "dec_v2_001",
            "alarm_id": "alarm_v2",
            "source": "orchestrator",
            "action": "confirm",
            "confidence": 0.8,
            "reasoning": "test",
            "tool_calls": [],
            "reasoning_steps": [],
            "agent_id": "orchestrator",
            "sub_decisions": [
                {"agent_id": "perception", "agent_name": "感知Agent", "status": "success"},
            ],
            "created_at": "2026-01-01T00:00:00",
        }
        db_module.save_agent_decision(decision)

        results = db_module.get_decisions_by_alarm("alarm_v2")
        assert len(results) == 1
        assert results[0]["agent_id"] == "orchestrator"
        assert len(results[0]["sub_decisions"]) == 1
        assert results[0]["sub_decisions"][0]["agent_id"] == "perception"

    def test_legacy_data_defaults(self, db_module):
        conn = db_module._get_conn()
        try:
            conn.execute("""
                INSERT INTO agent_decisions 
                (id, alarm_id, source, action, confidence, reasoning, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, ("legacy_001", "alarm_legacy", "ai", "confirm", 0.7, "old", "2025-01-01T00:00:00"))
            conn.commit()
        finally:
            conn.close()

        results = db_module.get_decisions_by_alarm("alarm_legacy")
        assert len(results) == 1

    def test_stats_by_agent(self, db_module):
        from datetime import datetime
        today = datetime.now().strftime("%Y-%m-%d")

        for i, agent_id in enumerate(["orchestrator", "orchestrator", "legacy"]):
            db_module.save_agent_decision({
                "id": f"stat_{i}",
                "alarm_id": f"alarm_stat_{i}",
                "source": "orchestrator" if agent_id == "orchestrator" else "ai",
                "action": "confirm",
                "confidence": 0.7,
                "reasoning": "test",
                "agent_id": agent_id,
                "sub_decisions": [],
                "created_at": f"{today}T10:00:00",
            })

        stats = db_module.get_agent_stats()
        assert "by_agent" in stats
        assert stats["by_agent"]["orchestrator"] == 2
        assert stats["by_agent"]["legacy"] == 1
