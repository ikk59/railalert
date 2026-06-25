"""SSE 客户端注册中心 + 跨线程安全广播.

设计要点
--------
- `register()` 返回一个 `asyncio.Queue` 供 route 的 `event_generator` 读取
- `broadcast()` 可从任意线程调用（MQTT 回调线程 / 主事件循环）:
  * 若 `bind(loop)` 已注入 loop 且在运行，使用 ``loop.call_soon_threadsafe``
    把 ``put_nowait`` 调度到 loop 线程上执行 — 解决 Python 3.10+ 关于
    "从其他线程触碰 asyncio.Queue" 的弃用警告
  * 若未绑定 loop（如测试同步路径），退化为直接 `put_nowait`
- `unregister()` 在 SSE finally 块内调用，自动清理已断开的订阅者
"""
from __future__ import annotations

import asyncio
import logging
from typing import Any, Dict, Optional, Set

logger = logging.getLogger(__name__)


class SseBroker:
    """管理 SSE 订阅者集合，并提供跨线程安全广播."""

    def __init__(self) -> None:
        self._subscribers: Set[asyncio.Queue] = set()
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        """在 FastAPI lifespan 启动时记录主事件循环.

        之后 ``broadcast`` 跨线程投递会通过 ``call_soon_threadsafe`` 把
        ``put_nowait`` 调度到此 loop 线程上执行，规避 3.10+ 跨线程触碰
        asyncio.Queue 的弃用警告。
        """
        self._loop = loop

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)

    def register(self) -> asyncio.Queue:
        """注册一个新订阅者，返回其专属 asyncio.Queue.

        队列上限 100 条：慢消费者（前端卡死）不会无限堆积，
        超出时 broadcast 端 ``put_nowait`` 抛 ``QueueFull`` 被吞掉并记 WARNING。
        """
        q: asyncio.Queue = asyncio.Queue(maxsize=100)
        self._subscribers.add(q)
        return q

    def unregister(self, q: asyncio.Queue) -> None:
        """注销订阅者（幂等）."""
        self._subscribers.discard(q)

    def broadcast(self, data: Any) -> None:
        """向所有订阅者推送 data. 线程安全."""
        if not self._subscribers:
            return
        for q in list(self._subscribers):
            self._enqueue(q, data)

    def _enqueue(self, q: asyncio.Queue, data: Any) -> None:
        loop = self._loop
        if loop is not None and loop.is_running():
            try:
                loop.call_soon_threadsafe(self._safe_put, q, data)
            except RuntimeError:
                self._safe_put(q, data)
        else:
            self._safe_put(q, data)

    @staticmethod
    def _safe_put(q: asyncio.Queue, data: Any) -> None:
        try:
            q.put_nowait(data)
        except asyncio.QueueFull:
            logger.warning("SSE 队列已满，丢弃一条推送")
        except Exception as e:
            logger.warning("SSE 广播失败: %s", e)


sse_broker = SseBroker()
