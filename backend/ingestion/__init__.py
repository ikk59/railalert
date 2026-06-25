"""SSE (Server-Sent Events) 接入层.

封装 main.py 原本散落的 `sse_queues` 全局集合与跨线程 `put_nowait` 风险，
对外提供可注入、可测试的 SseBroker。
"""
from ingestion.sse_handler import SseBroker, sse_broker

__all__ = ["SseBroker", "sse_broker"]
