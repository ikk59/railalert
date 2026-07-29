"""Unit tests for the demo dispatch (digital-twin) simulation engine."""
import pytest


@pytest.fixture
def dd(db_module):
    """Fresh demo_dispatch module bound to the per-test db (reloaded via main)."""
    import domain.demo_dispatch
    return domain.demo_dispatch


def _make_insp(task_id, status, progress=0, assignee_type="人工"):
    return {
        "id": task_id,
        "title": f"{task_id} 巡检",
        "rail_section": "上行线",
        "area": "K050+000 ~ K060+000",
        "planned_start": "2026-07-24 06:00",
        "planned_end": "2026-07-24 10:00",
        "actual_start": None,
        "actual_end": None,
        "assignee_type": assignee_type,
        "assignee_name": "李工",
        "status": status,
        "priority": "中",
        "progress": progress,
        "created_at": "2026-07-23 16:00",
    }


class TestAdvanceAllTasks:
    def test_executing_task_progress_increases(self, db_module, dd, monkeypatch):
        db_module.save_inspection(_make_insp("INSP-100", "执行中", progress=50))
        monkeypatch.setattr(dd.random, "randint", lambda a, b: 2)
        advanced = dd._advance_all_tasks()
        updated = db_module.get_inspection_by_id("INSP-100")
        assert advanced == 1
        assert updated["progress"] == 52
        assert updated["status"] == "执行中"

    def test_executing_task_completes_at_100(self, db_module, dd, monkeypatch):
        db_module.save_inspection(
            _make_insp("INSP-101", "执行中", progress=99, assignee_type="无人机")
        )
        monkeypatch.setattr(dd.random, "randint", lambda a, b: 5)
        dd._advance_all_tasks()
        updated = db_module.get_inspection_by_id("INSP-101")
        assert updated["progress"] == 100
        assert updated["status"] == "已完成"
        assert updated["actual_end"]

    def test_waiting_task_starts_below_threshold(self, db_module, dd, monkeypatch):
        db_module.save_inspection(_make_insp("INSP-102", "待执行", progress=0))
        monkeypatch.setattr(dd.random, "random", lambda: 0.0)
        monkeypatch.setattr(dd.random, "randint", lambda a, b: 3)
        dd._advance_all_tasks()
        updated = db_module.get_inspection_by_id("INSP-102")
        assert updated["status"] == "执行中"
        assert updated["progress"] == 3
        assert updated["actual_start"]

    def test_waiting_task_stays_above_threshold(self, db_module, dd, monkeypatch):
        db_module.save_inspection(_make_insp("INSP-103", "待执行", progress=0))
        monkeypatch.setattr(dd.random, "random", lambda: 0.9)
        advanced = dd._advance_all_tasks()
        updated = db_module.get_inspection_by_id("INSP-103")
        assert advanced == 0
        assert updated["status"] == "待执行"
        assert updated["progress"] == 0

    def test_completed_and_cancelled_unchanged(self, db_module, dd, monkeypatch):
        db_module.save_inspection(_make_insp("INSP-104", "已完成", progress=100))
        db_module.save_inspection(_make_insp("INSP-105", "已取消", progress=40))
        monkeypatch.setattr(dd.random, "randint", lambda a, b: 5)
        advanced = dd._advance_all_tasks()
        assert advanced == 0
        assert db_module.get_inspection_by_id("INSP-104")["progress"] == 100
        assert db_module.get_inspection_by_id("INSP-105")["progress"] == 40
