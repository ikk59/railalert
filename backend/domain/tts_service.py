"""TTS 服务抽象层：DashScope CosyVoice 语音合成。

失败时降级返回 None，前端据此显示纯文字。
"""
import asyncio
import logging
import os
from typing import Optional, Tuple

logger = logging.getLogger(__name__)

TTS_PROVIDER = os.getenv("TTS_PROVIDER", "dashscope")
TTS_MODEL = os.getenv("TTS_MODEL", "cosyvoice-v3.5-flash")
TTS_VOICE = os.getenv("TTS_VOICE", "longanxiang")
TTS_FORMAT = "mp3"
TTS_SAMPLE_RATE = 22050


def _synthesize_dashscope(text: str) -> Optional[Tuple[bytes, str]]:
    try:
        from dashscope.audio.tts_v2 import SpeechSynthesizer

        synthesizer = SpeechSynthesizer(
            model=TTS_MODEL,
            voice=TTS_VOICE,
            format=TTS_FORMAT,
            sample_rate=TTS_SAMPLE_RATE,
        )
        audio_data = synthesizer.call(text)
        if audio_data:
            return (audio_data, TTS_FORMAT)
        logger.warning("DashScope TTS 返回空数据")
        return None
    except Exception as e:
        logger.error("DashScope TTS 合成失败: %s", str(e)[:200])
        return None


async def synthesize_speech(text: str) -> Optional[Tuple[bytes, str]]:
    """合成语音，返回 (audio_bytes, format) 或 None（降级）。"""
    if not text or not text.strip():
        return None

    provider = TTS_PROVIDER.lower().strip()
    if not provider or provider in ("none", "off", "disabled"):
        return None

    if provider == "dashscope":
        return await asyncio.to_thread(_synthesize_dashscope, text)

    logger.warning("未知 TTS_PROVIDER: %s，降级为无音频", provider)
    return None
