"""运行时计数器.

将 main.py 原本的 `_metrics` 字典抽到此处,作为模块级单例 ``metrics``。
保留 dict 风格访问 (`metrics["k"] += 1`) 以最小化调用点改造成本;
额外提供 ``snapshot()`` / ``reset()`` 便于 /health 输出与测试清理。
"""
from __future__ import annotations

from typing import Any, Dict


class Metrics(dict):
    """计数器 dict 子类，提供 snapshot() 与 reset()."""

    def __init__(self) -> None:
        super().__init__(
            mqtt_msgs_total=0,
            ai_calls_total=0,
            ai_errors_total=0,
            sse_connections_total=0,
            alert_status_updates_total=0,
            agent_decisions_total=0,
        )

    def snapshot(self) -> Dict[str, int]:
        return dict(self)

    def reset(self) -> None:
        for k in self:
            self[k] = 0


metrics = Metrics()
