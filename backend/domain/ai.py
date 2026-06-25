import json
import logging
from typing import Any, Dict, Optional

from openai import AsyncOpenAI

logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = (
    "你是一个针对智能铁路监控系统设计的高级AI助手。"
    "你将接收到由物联网传感器上传的异常JSON数据，请根据数据进行深度处理与分析，"
    "并且用清晰且具有科技感的语言返回分析结果、潜在的风险点以及建议的应对策略。"
)


class AIAnalyzer:
    def __init__(self, client: AsyncOpenAI, model: str):
        self._client = client
        self._model = model

    async def analyze(self, event_data: Dict[str, Any], user_message: str) -> str:
        messages = [
            {"role": "system", "content": _SYSTEM_PROMPT},
            {
                "role": "user",
                "content": (
                    f"这是传入的最新传感器事件数据段：\n"
                    f"{json.dumps(event_data, ensure_ascii=False, indent=2)}\n\n"
                    f"人员指令：{user_message}"
                ),
            },
        ]
        logger.info("AI分析 正在调用AI服务...")
        completion = await self._client.chat.completions.create(
            model=self._model,
            messages=messages,
        )
        result = completion.choices[0].message.content
        logger.info("AI分析 成功获取结果，长度: %d", len(result))
        return result


ai_analyzer: Optional[AIAnalyzer] = None
