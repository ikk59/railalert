"""共享 DashScope OpenAI 客户端单例 + 模型名常量。

替代原先散落在 lifespan / vision / export 中的 3 份 AsyncOpenAI 构建代码。
"""
import os
from typing import Optional

from openai import AsyncOpenAI

TEXT_MODEL = "qwen-turbo"
CHAT_MODEL = "qwen-plus"
VL_MODEL = "qwen-vl-plus"
BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"

_client: Optional[AsyncOpenAI] = None


def get_openai_client() -> AsyncOpenAI:
    """Return the shared AsyncOpenAI client, creating it lazily on first use."""
    global _client
    if _client is None:
        _client = AsyncOpenAI(
            api_key=os.getenv("DASHSCOPE_API_KEY", "sk-placeholder"),
            base_url=BASE_URL,
        )
    return _client
