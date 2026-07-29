"""巡检任务数字孪生推演引擎 — 定期推进任务进度与状态。

DEMO_MODE=true 时启动，模拟巡检调度系统实时推进任务：待执行任务按概率错峰
转入执行中，执行中任务按人工/无人机不同速率推进进度，进度达 100% 自动标记
已完成并填充 actual_end。前端轮询 dispatch API 即可看到动态变化。
"""
import asyncio
import logging
import random
from datetime import datetime

import db
from storage.inspection_repository import inspection_repo

logger = logging.getLogger(__name__)

PROGRESS_SPEED_WORKER = 2   # 人工巡检每轮最大推进百分比
PROGRESS_SPEED_DRONE = 5    # 无人机每轮最大推进百分比
START_PROBABILITY = 0.3     # 待执行任务每轮转入执行中的概率（错峰启动）


def _now_hhmm() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def _advance_all_tasks() -> int:
    """遍历所有任务推进进度，返回本轮被推进的任务数。"""
    inspections = inspection_repo.get_all()
    advanced = 0

    for insp in inspections:
        status = insp.get("status")
        if status in ("已完成", "已取消"):
            continue

        if status == "待执行":
            if random.random() > START_PROBABILITY:
                continue
            insp["progress"] = random.randint(1, 5)
            insp["status"] = "执行中"
            if not insp.get("actual_start"):
                insp["actual_start"] = _now_hhmm()
        elif status == "执行中":
            is_drone = insp.get("assignee_type") == "无人机"
            speed = PROGRESS_SPEED_DRONE if is_drone else PROGRESS_SPEED_WORKER
            progress = min(100, insp.get("progress", 0) + random.randint(1, speed))
            insp["progress"] = progress
            if progress >= 100:
                insp["status"] = "已完成"
                if not insp.get("actual_end"):
                    insp["actual_end"] = _now_hhmm()
        else:
            continue

        db.save_inspection(insp)
        advanced += 1

    if advanced:
        logger.info("Demo Dispatch: 本轮推进 %d 个任务", advanced)
    return advanced


async def run_demo_dispatch(interval_seconds: float = 10.0) -> None:
    """主循环：每 interval_seconds 秒推进一次所有进行中任务。"""
    logger.info("Demo Dispatch 引擎已启动（模拟间隔 %.1f 秒）", interval_seconds)
    while True:
        try:
            await asyncio.sleep(interval_seconds)
            _advance_all_tasks()
        except asyncio.CancelledError:
            raise
        except Exception as e:
            logger.error("Demo Dispatch 推进异常: %s", str(e))
