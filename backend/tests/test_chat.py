"""Smoke tests for ChatEngine — basic message flow + invalid JSON arguments."""
import json
import pytest
from unittest.mock import AsyncMock, MagicMock

from domain.chat_engine import ChatEngine


class TestChatEngineSmoke:
    @pytest.mark.asyncio
    async def test_chat_no_client_returns_fallback(self):
        engine = ChatEngine(client=None)
        result = await engine.chat("safety_expert", [], "hello")
        assert "content" in result
        assert result["tool_calls"] == []
        assert result["cited_knowledge"] == []

    @pytest.mark.asyncio
    async def test_chat_unknown_role_returns_error(self):
        mock_client = MagicMock()
        engine = ChatEngine(client=mock_client)
        result = await engine.chat("nonexistent_role", [], "hello")
        assert "未知角色" in result["content"]

    @pytest.mark.asyncio
    async def test_chat_direct_response_no_tools(self):
        mock_client = MagicMock()
        fake_message = MagicMock(content="分析完成", tool_calls=None)
        fake_choice = MagicMock(message=fake_message)
        mock_client.chat.completions.create = AsyncMock(
            return_value=MagicMock(choices=[fake_choice])
        )

        engine = ChatEngine(client=mock_client)
        result = await engine.chat("safety_expert", [], "分析一下落石告警")

        assert result["content"] == "分析完成"
        assert result["tool_calls"] == []
        mock_client.chat.completions.create.assert_called_once()

    @pytest.mark.asyncio
    async def test_chat_with_tool_call_invalid_json_args(self):
        mock_client = MagicMock()

        tool_call = MagicMock()
        tool_call.id = "tc_bad_json"
        tool_call.function.name = "search_knowledge"
        tool_call.function.arguments = "{invalid json!!!"

        first_message = MagicMock(content="", tool_calls=[tool_call])
        first_choice = MagicMock(message=first_message)

        final_message = MagicMock(content="分析完成", tool_calls=None)
        final_choice = MagicMock(message=final_message)

        mock_client.chat.completions.create = AsyncMock(
            side_effect=[
                MagicMock(choices=[first_choice]),
                MagicMock(choices=[final_choice]),
            ]
        )

        async def mock_tool_executor(name, args):
            return {"status": "ok", "items": []}

        engine = ChatEngine(client=mock_client)
        engine.set_tool_executor(mock_tool_executor)
        result = await engine.chat("safety_expert", [], "搜索知识库")

        assert result["content"] == "分析完成"
        assert len(result["tool_calls"]) == 1
        assert result["tool_calls"][0]["args"] == {}

    @pytest.mark.asyncio
    async def test_chat_exception_returns_error_message(self):
        mock_client = MagicMock()
        mock_client.chat.completions.create = AsyncMock(
            side_effect=RuntimeError("API connection failed")
        )

        engine = ChatEngine(client=mock_client)
        result = await engine.chat("safety_expert", [], "hello")

        assert "异常" in result["content"] or "failed" in result["content"].lower()
