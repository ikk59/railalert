"""Unit tests for voice API routes."""
import base64
from unittest.mock import AsyncMock, patch


def _create_conversation(client, role="safety_expert"):
    res = client.post("/api/chat/conversations", json={"role": role, "title": "语音测试"})
    assert res.status_code == 200
    return res.json()["id"]


@patch("routers.voice.voice_chat", new_callable=AsyncMock)
@patch("routers.voice.synthesize_speech", new_callable=AsyncMock)
def test_voice_chat_returns_audio(mock_tts, mock_voice, client):
    mock_voice.return_value = {"content": "上行线有3条告警，请注意安全。"}
    mock_tts.return_value = (b"fake-audio-data", "mp3")

    conv_id = _create_conversation(client)
    res = client.post("/api/voice/chat", json={
        "text": "上行线什么情况？",
        "role": "safety_expert",
        "conversation_id": conv_id,
    })
    assert res.status_code == 200
    body = res.json()
    assert "content" in body
    assert body["audio_base64"] == base64.b64encode(b"fake-audio-data").decode("utf-8")
    assert body["audio_format"] == "mp3"
    assert body["cited_knowledge"] == []


@patch("routers.voice.voice_chat", new_callable=AsyncMock)
@patch("routers.voice.synthesize_speech", new_callable=AsyncMock)
def test_voice_chat_tts_none_returns_null_audio(mock_tts, mock_voice, client):
    mock_voice.return_value = {"content": "当前无异常。"}
    mock_tts.return_value = None

    conv_id = _create_conversation(client)
    res = client.post("/api/voice/chat", json={
        "text": "有什么告警？",
        "role": "safety_expert",
        "conversation_id": conv_id,
    })
    assert res.status_code == 200
    body = res.json()
    assert body["audio_base64"] is None
    assert body["audio_format"] is None
    assert body["content"] == "当前无异常。"


@patch("routers.voice.voice_chat", new_callable=AsyncMock)
@patch("routers.voice.synthesize_speech", new_callable=AsyncMock)
def test_voice_quick_returns_audio(mock_tts, mock_voice, client):
    mock_voice.return_value = {"content": "今日有1条紧急告警。"}
    mock_tts.return_value = (b"quick-audio", "mp3")

    res = client.post("/api/voice/quick", json={"text": "今天有什么告警？"})
    assert res.status_code == 200
    body = res.json()
    assert body["audio_base64"] == base64.b64encode(b"quick-audio").decode("utf-8")
    assert body["audio_format"] == "mp3"
    assert "今日有1条紧急告警。" in body["content"]


def test_voice_chat_invalid_conversation(client):
    res = client.post("/api/voice/chat", json={
        "text": "test",
        "role": "safety_expert",
        "conversation_id": "nonexistent-conv-id",
    })
    assert res.status_code == 404


def test_voice_chat_missing_text(client):
    res = client.post("/api/voice/chat", json={
        "role": "safety_expert",
        "conversation_id": "some-id",
    })
    assert res.status_code == 422


def test_voice_quick_missing_text(client):
    res = client.post("/api/voice/quick", json={})
    assert res.status_code == 422


def test_voice_chat_invalid_role(client):
    conv_id = _create_conversation(client)
    res = client.post("/api/voice/chat", json={
        "text": "test",
        "role": "nonexistent_role",
        "conversation_id": conv_id,
    })
    assert res.status_code == 422


@patch("routers.voice.voice_chat", new_callable=AsyncMock)
@patch("routers.voice.synthesize_speech", new_callable=AsyncMock)
def test_voice_message_audio_endpoint(mock_tts, mock_voice, client):
    mock_voice.return_value = {"content": "测试音频。"}
    mock_tts.return_value = (b"test-audio-bytes", "mp3")

    conv_id = _create_conversation(client)
    chat_res = client.post("/api/voice/chat", json={
        "text": "测试",
        "role": "safety_expert",
        "conversation_id": conv_id,
    })
    message_id = chat_res.json()["id"]

    audio_res = client.get(f"/api/voice/messages/{message_id}/audio")
    assert audio_res.status_code == 200
    audio_body = audio_res.json()
    assert audio_body["audio_base64"] == base64.b64encode(b"test-audio-bytes").decode("utf-8")
    assert audio_body["audio_format"] == "mp3"


def test_voice_message_audio_not_found(client):
    res = client.get("/api/voice/messages/nonexistent-message-id/audio")
    assert res.status_code == 404


@patch("routers.voice.voice_chat", new_callable=AsyncMock)
@patch("routers.voice.synthesize_speech", new_callable=AsyncMock)
def test_voice_quick_with_rail_section_context(mock_tts, mock_voice, client):
    mock_voice.return_value = {"content": "下行线今日有 3 条告警。"}
    mock_tts.return_value = (b"ctx-audio", "mp3")

    res = client.post("/api/voice/quick", json={
        "text": "这个区段什么情况？",
        "rail_section": "下行线",
    })
    assert res.status_code == 200
    body = res.json()
    assert body["content"] == "下行线今日有 3 条告警。"
    assert body["audio_format"] == "mp3"
    assert body["detail_url"] == "/ai"
    assert mock_voice.call_args.kwargs.get("context_text") is not None


@patch("routers.voice.voice_chat", new_callable=AsyncMock)
@patch("routers.voice.synthesize_speech", new_callable=AsyncMock)
def test_voice_quick_without_context(mock_tts, mock_voice, client):
    mock_voice.return_value = {"content": "今日无紧急告警。"}
    mock_tts.return_value = (b"no-ctx", "mp3")

    res = client.post("/api/voice/quick", json={"text": "今天有什么告警？"})
    assert res.status_code == 200
    assert mock_voice.call_args.kwargs.get("context_text") is None
