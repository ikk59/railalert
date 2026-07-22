"""DashScope VL (Vision-Language) model wrapper for image analysis."""
import base64
import logging
from typing import Any, Dict, Optional

from openai import AsyncOpenAI

logger = logging.getLogger(__name__)

VL_PROMPT = (
    "你是铁路轨道安全分析专家。请仔细分析这张铁路轨道图片，完成以下任务：\n\n"
    "1. **异物识别**：是否存在异物/障碍物？如果有，是什么类型？\n"
    "2. **位置判断**：异物位于轨道的什么位置？（轨道中心/左侧/右侧/安全区域外）\n"
    "3. **风险评估**：对行车安全的威胁程度？（高/中/低/无）\n"
    "4. **处置建议**：应该采取什么措施？\n\n"
    "请以结构化方式回答，使用中文。如果没有发现异物，请说明轨道状态正常。"
)


async def analyze_image(
    client: AsyncOpenAI,
    image_base64: str,
    model: str = "qwen-vl-plus",
    custom_prompt: Optional[str] = None,
) -> Dict[str, Any]:
    """Analyze a railway track image using DashScope VL model."""
    try:
        completion = await client.chat.completions.create(
            model=model,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": custom_prompt or VL_PROMPT},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{image_base64}"},
                        },
                    ],
                }
            ],
        )
        return {
            "status": "ok",
            "content": completion.choices[0].message.content,
            "model": model,
        }
    except Exception as e:
        logger.error("VL analysis error: %s", str(e))
        return {"status": "error", "message": str(e)[:200], "content": None}
