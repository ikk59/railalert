import sqlite3
import json
import os
from typing import List, Dict, Any
from datetime import datetime

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(__file__), "data.db"))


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
        conn.commit()
    finally:
        conn.close()


_ensure_table()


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
