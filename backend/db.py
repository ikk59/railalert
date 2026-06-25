import sqlite3
import json
import os
from typing import List, Dict, Any, Optional
from datetime import datetime

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(__file__), "data.db"))

# Relative path from backend/ to frontend mock data used for initial seeding.
_MOCK_DIR = os.path.join(os.path.dirname(__file__), "..", "frontend", "src", "mocks", "static")


def _get_conn():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _ensure_table():
    conn = _get_conn()
    try:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS detections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                data TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS inspections (
                id TEXT PRIMARY KEY,
                data TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS knowledge_items (
                id TEXT PRIMARY KEY,
                category TEXT NOT NULL,
                data TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_knowledge_category
            ON knowledge_items(category)
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS alert_overrides (
                alarm_id TEXT PRIMARY KEY,
                status TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        conn.commit()
    finally:
        conn.close()


_ensure_table()


def _read_mock_json(filename: str) -> Any:
    path = os.path.join(_MOCK_DIR, filename)
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def seed_initial_data() -> None:
    """Seed inspections and knowledge tables from frontend mock JSON if empty."""
    inspections_json = _read_mock_json("inspections.json")
    if inspections_json is not None and not get_all_inspections():
        for item in inspections_json:
            save_inspection(item)

    knowledge_json = _read_mock_json("knowledge.json")
    if knowledge_json is not None and not any(get_all_knowledge().values()):
        for category, items in knowledge_json.items():
            for item in items:
                save_knowledge_item(item, bucket=category)


def save_data(data: Dict[str, Any]) -> None:
    conn = _get_conn()
    try:
        conn.execute(
            "INSERT INTO detections (data, created_at) VALUES (?, ?)",
            (json.dumps(data, ensure_ascii=False), datetime.now().isoformat()),
        )
        conn.commit()
    finally:
        conn.close()


def get_all_data() -> List[Dict[str, Any]]:
    conn = _get_conn()
    try:
        rows = conn.execute("SELECT data FROM detections ORDER BY id").fetchall()
        return [json.loads(row["data"]) for row in rows]
    finally:
        conn.close()


def get_latest_data() -> Dict[str, Any]:
    conn = _get_conn()
    try:
        row = conn.execute("SELECT data FROM detections ORDER BY id DESC LIMIT 1").fetchone()
        return json.loads(row["data"]) if row else None
    finally:
        conn.close()


def count_data() -> int:
    conn = _get_conn()
    try:
        row = conn.execute("SELECT COUNT(*) AS n FROM detections").fetchone()
        return row["n"]
    finally:
        conn.close()


def get_all_overrides() -> Dict[str, str]:
    """Return {alarm_id: status} mapping for all manual status overrides."""
    conn = _get_conn()
    try:
        rows = conn.execute("SELECT alarm_id, status FROM alert_overrides").fetchall()
        return {row["alarm_id"]: row["status"] for row in rows}
    finally:
        conn.close()


def get_alert_override(alarm_id: str) -> Optional[str]:
    conn = _get_conn()
    try:
        row = conn.execute(
            "SELECT status FROM alert_overrides WHERE alarm_id = ?", (alarm_id,)
        ).fetchone()
        return row["status"] if row else None
    finally:
        conn.close()


def set_alert_override(alarm_id: str, status: str) -> None:
    """Upsert a status override for the given alarm_id."""
    conn = _get_conn()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO alert_overrides (alarm_id, status, updated_at) VALUES (?, ?, ?)",
            (alarm_id, status, datetime.now().isoformat()),
        )
        conn.commit()
    finally:
        conn.close()


def save_inspection(data: Dict[str, Any]) -> None:
    conn = _get_conn()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO inspections (id, data, created_at) VALUES (?, ?, ?)",
            (data["id"], json.dumps(data, ensure_ascii=False), datetime.now().isoformat()),
        )
        conn.commit()
    finally:
        conn.close()


def get_all_inspections() -> List[Dict[str, Any]]:
    conn = _get_conn()
    try:
        rows = conn.execute("SELECT data FROM inspections ORDER BY created_at, id").fetchall()
        return [json.loads(row["data"]) for row in rows]
    finally:
        conn.close()


def save_knowledge_item(data: Dict[str, Any], bucket: str = None) -> None:
    """Persist a knowledge item.

    ``bucket`` is the storage grouping key (e.g. ``devices``) and may differ
    from the item's own ``category`` label (e.g. ``轨道设备``) which is kept
    intact inside ``data`` for display purposes.
    """
    conn = _get_conn()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO knowledge_items (id, category, data, created_at) VALUES (?, ?, ?, ?)",
            (data["id"], bucket or data.get("category", ""), json.dumps(data, ensure_ascii=False), datetime.now().isoformat()),
        )
        conn.commit()
    finally:
        conn.close()


def get_knowledge_by_category(category: str) -> List[Dict[str, Any]]:
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT data FROM knowledge_items WHERE category = ? ORDER BY created_at, id",
            (category,),
        ).fetchall()
        return [json.loads(row["data"]) for row in rows]
    finally:
        conn.close()


def get_all_knowledge() -> Dict[str, List[Dict[str, Any]]]:
    categories = ["devices", "repairs", "regulations", "cases"]
    result = {cat: [] for cat in categories}
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT category, data FROM knowledge_items ORDER BY created_at, id"
        ).fetchall()
        for row in rows:
            cat = row["category"]
            if cat in result:
                result[cat].append(json.loads(row["data"]))
        return result
    finally:
        conn.close()
