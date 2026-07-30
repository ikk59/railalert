import sqlite3
import json
import os
from contextlib import contextmanager
from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(__file__), "data.db"))

_SEED_DIR = os.path.join(os.path.dirname(__file__), "data", "seed")


@contextmanager
def _conn():
    """Connection context manager with WAL mode. Commits on success, rolls back on error."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _get_conn():
    """Legacy helper for external callers (data_cleanup, routers). Prefer _conn() context manager."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def _has_column(conn, table: str, column: str) -> bool:
    return column in {row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}


def _ensure_table():
    with _conn() as conn:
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
        conn.execute("""
            CREATE TABLE IF NOT EXISTS equipment_overrides (
                id TEXT PRIMARY KEY,
                status TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS agent_decisions (
                id TEXT PRIMARY KEY,
                alarm_id TEXT NOT NULL,
                source TEXT NOT NULL,
                action TEXT NOT NULL,
                confidence REAL,
                reasoning TEXT,
                human_action TEXT,
                human_notes TEXT,
                created_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_agent_decisions_alarm_id
            ON agent_decisions(alarm_id)
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                role TEXT NOT NULL,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                image_url TEXT,
                cited_knowledge TEXT,
                tool_calls TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id)
            )
        """)
        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_messages_conv
            ON messages(conversation_id, created_at)
        """)
        _migrate_alert_overrides(conn)
        _migrate_agent_decisions(conn)
        _migrate_agent_decisions_v2(conn)
        _migrate_knowledge_items(conn)
        _migrate_knowledge_references(conn)
        _migrate_detections_alarm_id(conn)
        _migrate_messages_audio(conn)


def _migrate_detections_alarm_id(conn):
    """Add indexed alarm_id column to detections for O(1) lookups."""
    if not _has_column(conn, "detections", "alarm_id"):
        conn.execute("ALTER TABLE detections ADD COLUMN alarm_id TEXT")
        conn.execute("UPDATE detections SET alarm_id = json_extract(data, '$.alarm_id')")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_detections_alarm_id ON detections(alarm_id)")


def _migrate_alert_overrides(conn):
    """Add Agent-related columns to alert_overrides if not exist."""
    migrations = [
        ("decided_by", "TEXT"),
        ("agent_action", "TEXT"),
        ("agent_confidence", "REAL"),
        ("agent_reasoning", "TEXT"),
        ("agent_source", "TEXT"),
        ("notes", "TEXT"),
        ("resolved_at", "TEXT"),
    ]
    for col_name, col_type in migrations:
        if not _has_column(conn, "alert_overrides", col_name):
            conn.execute(f"ALTER TABLE alert_overrides ADD COLUMN {col_name} {col_type}")


def _migrate_agent_decisions(conn):
    """Add tool_calls and reasoning_steps columns to agent_decisions if not exist."""
    for col_name, col_type in [("tool_calls", "TEXT"), ("reasoning_steps", "TEXT")]:
        if not _has_column(conn, "agent_decisions", col_name):
            conn.execute(f"ALTER TABLE agent_decisions ADD COLUMN {col_name} {col_type}")


def _migrate_agent_decisions_v2(conn):
    """Add agent_id and sub_decisions columns for multi-agent orchestrator."""
    migrations = [
        ("agent_id", "TEXT DEFAULT 'legacy'"),
        ("sub_decisions", "TEXT DEFAULT '[]'"),
    ]
    for col_name, col_type in migrations:
        if not _has_column(conn, "agent_decisions", col_name):
            conn.execute(f"ALTER TABLE agent_decisions ADD COLUMN {col_name} {col_type}")

    conn.execute("UPDATE agent_decisions SET agent_id = 'legacy' WHERE agent_id IS NULL")
    conn.execute("UPDATE agent_decisions SET sub_decisions = '[]' WHERE sub_decisions IS NULL")


def _migrate_knowledge_items(conn):
    """Add reference_count column to knowledge_items if not exist."""
    if not _has_column(conn, "knowledge_items", "reference_count"):
        conn.execute("ALTER TABLE knowledge_items ADD COLUMN reference_count INTEGER DEFAULT 0")


def _migrate_knowledge_references(conn):
    """Create knowledge_references log table if not exist."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS knowledge_references (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            knowledge_id TEXT NOT NULL,
            source_type TEXT NOT NULL,
            source_id TEXT NOT NULL,
            alarm_id TEXT,
            created_at TEXT NOT NULL
        )
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_knowledge_refs_kid
        ON knowledge_references(knowledge_id)
    """)


def _migrate_messages_audio(conn):
    """Add audio columns to messages table for voice chat support."""
    for col_name, col_type in [("audio_base64", "TEXT"), ("audio_format", "TEXT")]:
        if not _has_column(conn, "messages", col_name):
            conn.execute(f"ALTER TABLE messages ADD COLUMN {col_name} {col_type}")


_ensure_table()


# ---------------------------------------------------------------------------
# Seed data
# ---------------------------------------------------------------------------

def _read_seed_json(filename: str) -> Any:
    path = os.path.join(_SEED_DIR, filename)
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def _shift_date(value: str, offset_days: int) -> str:
    if not isinstance(value, str):
        return value
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(value, fmt)
            return (dt + timedelta(days=offset_days)).strftime(fmt)
        except ValueError:
            continue
    return value


def _compute_inspection_offset(inspections: List[Dict[str, Any]]) -> int:
    dates = []
    for item in inspections:
        for key in ("planned_start", "actual_start", "created_at"):
            raw = item.get(key)
            if not isinstance(raw, str):
                continue
            for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
                try:
                    dates.append(datetime.strptime(raw, fmt))
                    break
                except ValueError:
                    continue
    if not dates:
        return 0
    earliest = min(dates)
    target = datetime.now() - timedelta(days=2)
    return (target.date() - earliest.date()).days


def seed_initial_data() -> None:
    inspections_json = _read_seed_json("inspections.json")
    if inspections_json is not None and not get_all_inspections():
        offset = _compute_inspection_offset(inspections_json)
        for item in inspections_json:
            for key in ("planned_start", "planned_end", "actual_start", "actual_end", "created_at"):
                if key in item:
                    item[key] = _shift_date(item[key], offset)
            save_inspection(item)

    knowledge_json = _read_seed_json("knowledge.json")
    if knowledge_json is not None and not any(get_all_knowledge().values()):
        for category, items in knowledge_json.items():
            for item in items:
                save_knowledge_item(item, bucket=category)

    # Ensure all knowledge items have non-zero initial reference counts
    _ensure_initial_reference_counts()


def _ensure_initial_reference_counts() -> None:
    """Ensure all knowledge items have non-zero initial reference counts.

    For items with reference_count=0, set a random initial count based on category.
    Also creates matching knowledge_references records for realistic data.
    """
    import random
    from datetime import datetime, timedelta
    with _conn() as conn:
        rows = conn.execute(
            "SELECT id, category FROM knowledge_items WHERE reference_count IS NULL OR reference_count = 0"
        ).fetchall()
        if not rows:
            return
        for row in rows:
            kid = row["id"]
            cat = row["category"]
            if cat in ("devices", "repairs"):
                ref_count = random.randint(3, 15)
            elif cat == "regulations":
                ref_count = random.randint(20, 45)
            else:
                ref_count = random.randint(30, 60)
            conn.execute(
                "UPDATE knowledge_items SET reference_count = ? WHERE id = ?",
                (ref_count, kid),
            )
            source_types = ["agent_decision", "chat_message"]
            base_time = datetime.now() - timedelta(days=random.randint(1, 30))
            for i in range(ref_count):
                ref_time = base_time + timedelta(hours=i * random.randint(1, 6))
                conn.execute(
                    """INSERT INTO knowledge_references
                       (knowledge_id, source_type, source_id, alarm_id, created_at)
                       VALUES (?, ?, ?, ?, ?)""",
                    (kid, random.choice(source_types), f"seed_{kid}_{i}", None, ref_time.isoformat()),
                )


# ---------------------------------------------------------------------------
# Detections
# ---------------------------------------------------------------------------

def save_data(data: Dict[str, Any]) -> None:
    alarm_id = data.get("alarm_id")
    with _conn() as conn:
        conn.execute(
            "INSERT INTO detections (data, alarm_id, created_at) VALUES (?, ?, ?)",
            (json.dumps(data, ensure_ascii=False), alarm_id, datetime.now().isoformat()),
        )


def get_all_data() -> List[Dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute("SELECT data FROM detections ORDER BY id").fetchall()
        return [json.loads(row["data"]) for row in rows]


def get_latest_data() -> Optional[Dict[str, Any]]:
    with _conn() as conn:
        row = conn.execute("SELECT data FROM detections ORDER BY id DESC LIMIT 1").fetchone()
        return json.loads(row["data"]) if row else None


def count_data() -> int:
    with _conn() as conn:
        return conn.execute("SELECT COUNT(*) AS n FROM detections").fetchone()["n"]


def get_max_alarm_id_number() -> int:
    with _conn() as conn:
        row = conn.execute(
            "SELECT MAX(CAST(SUBSTR(alarm_id, 5) AS INTEGER)) AS m FROM detections WHERE alarm_id LIKE 'ALM-%'"
        ).fetchone()
        return row["m"] or 0


def alarm_exists(alarm_id: str) -> bool:
    """O(1) existence check via indexed alarm_id column."""
    with _conn() as conn:
        row = conn.execute("SELECT 1 FROM detections WHERE alarm_id = ? LIMIT 1", (alarm_id,)).fetchone()
        return row is not None


def get_detection_by_alarm_id(alarm_id: str) -> Optional[Dict[str, Any]]:
    """Return the latest detection event for a given alarm_id, or None."""
    with _conn() as conn:
        row = conn.execute(
            "SELECT data FROM detections WHERE alarm_id = ? ORDER BY id DESC LIMIT 1", (alarm_id,)
        ).fetchone()
        return json.loads(row["data"]) if row else None


# ---------------------------------------------------------------------------
# Alert overrides
# ---------------------------------------------------------------------------

def set_alert_override(alarm_id: str, status: str) -> None:
    with _conn() as conn:
        conn.execute("""
            INSERT INTO alert_overrides (alarm_id, status, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(alarm_id) DO UPDATE SET
                status = excluded.status,
                updated_at = excluded.updated_at
        """, (alarm_id, status, datetime.now().isoformat()))


def set_agent_suggestion(alarm_id: str, action: str, confidence: float, reasoning: str, source: str) -> None:
    with _conn() as conn:
        conn.execute("""
            INSERT INTO alert_overrides
            (alarm_id, status, updated_at, decided_by, agent_action, agent_confidence, agent_reasoning, agent_source)
            VALUES (?, '未确认', ?, 'agent', ?, ?, ?, ?)
            ON CONFLICT(alarm_id) DO UPDATE SET
                agent_action = excluded.agent_action,
                agent_confidence = excluded.agent_confidence,
                agent_reasoning = excluded.agent_reasoning,
                agent_source = excluded.agent_source,
                updated_at = excluded.updated_at
        """, (alarm_id, datetime.now().isoformat(), action, confidence, reasoning, source))


def get_alert_override_with_agent(alarm_id: str) -> Optional[Dict[str, Any]]:
    with _conn() as conn:
        row = conn.execute("SELECT * FROM alert_overrides WHERE alarm_id = ?", (alarm_id,)).fetchone()
        return dict(row) if row else None


def get_all_overrides_with_agent() -> List[Dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute("SELECT * FROM alert_overrides ORDER BY updated_at DESC").fetchall()
        return [dict(row) for row in rows]


def update_alert_review(alarm_id: str, status: str, notes: Optional[str] = None) -> None:
    with _conn() as conn:
        conn.execute("""
            INSERT INTO alert_overrides (alarm_id, status, notes, resolved_at, decided_by, updated_at)
            VALUES (?, ?, ?, ?, 'human', ?)
            ON CONFLICT(alarm_id) DO UPDATE SET
                status = excluded.status,
                notes = excluded.notes,
                resolved_at = excluded.resolved_at,
                decided_by = 'human',
                updated_at = excluded.updated_at
        """, (alarm_id, status, notes, datetime.now().isoformat(), datetime.now().isoformat()))


# ---------------------------------------------------------------------------
# Equipment overrides
# ---------------------------------------------------------------------------

def set_equipment_override(eq_id: str, status: str) -> None:
    with _conn() as conn:
        conn.execute("""
            INSERT INTO equipment_overrides (id, status) VALUES (?, ?)
            ON CONFLICT(id) DO UPDATE SET status = excluded.status
        """, (eq_id, status))


def get_equipment_overrides() -> Dict[str, str]:
    with _conn() as conn:
        rows = conn.execute("SELECT id, status FROM equipment_overrides").fetchall()
        return {row["id"]: row["status"] for row in rows}


# ---------------------------------------------------------------------------
# Inspections
# ---------------------------------------------------------------------------

def save_inspection(data: Dict[str, Any]) -> None:
    with _conn() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO inspections (id, data, created_at) VALUES (?, ?, ?)",
            (data["id"], json.dumps(data, ensure_ascii=False), datetime.now().isoformat()),
        )


def get_all_inspections() -> List[Dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute("SELECT data FROM inspections ORDER BY created_at, id").fetchall()
        return [json.loads(row["data"]) for row in rows]


def get_inspection_by_id(task_id: str) -> Optional[Dict[str, Any]]:
    with _conn() as conn:
        row = conn.execute(
            "SELECT data FROM inspections WHERE id = ?", (task_id,)
        ).fetchone()
        if row is None:
            return None
        return json.loads(row["data"])


def get_alerts_summary_by_section(rail_section: str) -> Dict[str, Any]:
    """聚合指定区段的告警统计：总数、各级别数量、最近一条告警类型与时间。"""
    events = get_all_data()
    filtered = [e for e in events if e.get("rail_section") == rail_section]
    total = len(filtered)
    by_level = {"紧急告警": 0, "重要告警": 0, "一般告警": 0}
    last_type: Optional[str] = None
    last_at: Optional[str] = None
    last_ts = -1
    for e in filtered:
        level = e.get("alarm_level")
        if level in by_level:
            by_level[level] += 1
        ts = e.get("timestamp") or 0
        if ts > last_ts:
            last_ts = ts
            last_type = (
                e.get("foreign_body_type")
                or e.get("detect_event")
                or "未知"
            )
            if ts:
                try:
                    last_at = datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M")
                except (OSError, ValueError):
                    last_at = None
    return {
        "rail_section": rail_section,
        "total": total,
        "by_level": by_level,
        "last_alert_type": last_type,
        "last_alert_at": last_at,
    }


# ---------------------------------------------------------------------------
# Knowledge items
# ---------------------------------------------------------------------------

def save_knowledge_item(data: Dict[str, Any], bucket: str = None) -> None:
    with _conn() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO knowledge_items (id, category, data, created_at) VALUES (?, ?, ?, ?)",
            (data["id"], bucket or data.get("category", ""), json.dumps(data, ensure_ascii=False), datetime.now().isoformat()),
        )


def delete_knowledge_item(knowledge_id: str) -> bool:
    with _conn() as conn:
        cursor = conn.execute("DELETE FROM knowledge_items WHERE id = ?", (knowledge_id,))
        conn.execute("DELETE FROM knowledge_references WHERE knowledge_id = ?", (knowledge_id,))
        return cursor.rowcount > 0


def get_knowledge_item(knowledge_id: str) -> Optional[Dict[str, Any]]:
    with _conn() as conn:
        row = conn.execute(
            "SELECT category, data, reference_count FROM knowledge_items WHERE id = ?",
            (knowledge_id,),
        ).fetchone()
        if not row:
            return None
        item = json.loads(row["data"])
        item["bucket"] = row["category"]
        item["reference_count"] = row["reference_count"] or 0
        return item


def get_all_knowledge() -> Dict[str, List[Dict[str, Any]]]:
    categories = ["devices", "repairs", "regulations", "cases"]
    result = {cat: [] for cat in categories}
    with _conn() as conn:
        rows = conn.execute(
            "SELECT category, data, reference_count FROM knowledge_items ORDER BY created_at, id"
        ).fetchall()
        for row in rows:
            cat = row["category"]
            if cat in result:
                item = json.loads(row["data"])
                item["reference_count"] = row["reference_count"] or 0
                result[cat].append(item)
    return result


def get_all_knowledge_flat() -> List[Dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT category, data FROM knowledge_items ORDER BY created_at, id"
        ).fetchall()
        result = []
        for row in rows:
            item = json.loads(row["data"])
            item["bucket"] = row["category"]
            result.append(item)
        return result


def increment_knowledge_reference_counts(
    ids: List[str],
    source_type: Optional[str] = None,
    source_id: Optional[str] = None,
    alarm_id: Optional[str] = None,
) -> None:
    unique_ids = list(set(ids))
    if not unique_ids:
        return
    with _conn() as conn:
        for kid in unique_ids:
            conn.execute(
                "UPDATE knowledge_items SET reference_count = reference_count + 1 WHERE id = ?",
                (kid,),
            )
            if source_type and source_id:
                conn.execute(
                    """INSERT INTO knowledge_references
                       (knowledge_id, source_type, source_id, alarm_id, created_at)
                       VALUES (?, ?, ?, ?, ?)""",
                    (kid, source_type, source_id, alarm_id, datetime.now().isoformat()),
                )


def get_knowledge_neighbors(knowledge_id: str, top_k: int = 8) -> Dict[str, Any]:
    with _conn() as conn:
        target_row = conn.execute(
            "SELECT category, data FROM knowledge_items WHERE id = ?", (knowledge_id,)
        ).fetchone()
        if not target_row:
            return {"nodes": [], "edges": []}

        target_data = json.loads(target_row["data"])
        target_bucket = target_row["category"]
        target_tags = set(target_data.get("tags", []))
        target_location = target_data.get("location", "")
        target_foreign_body = target_data.get("foreign_body", "")

        rows = conn.execute(
            "SELECT id, category, data, reference_count FROM knowledge_items ORDER BY created_at, id"
        ).fetchall()

        nodes = []
        edges = []
        for row in rows:
            if row["id"] == knowledge_id:
                continue
            item_data = json.loads(row["data"])
            item_tags = set(item_data.get("tags", []))
            item_location = item_data.get("location", "")
            item_foreign_body = item_data.get("foreign_body", "")

            weight = 0.0
            if row["category"] == target_bucket:
                weight += 0.3
            shared = target_tags & item_tags
            weight += len(shared) * 0.2
            if target_location and target_location == item_location:
                weight += 0.3
            if target_foreign_body and target_foreign_body == item_foreign_body:
                weight += 0.3

            if weight >= 0.3:
                nodes.append({
                    "id": row["id"],
                    "title": item_data.get("title", ""),
                    "category": row["category"],
                    "refs": row["reference_count"] or 0,
                    "weight": round(weight, 2),
                })
                edges.append({"source": knowledge_id, "target": row["id"], "weight": round(weight, 2)})

        nodes.sort(key=lambda n: n["weight"], reverse=True)
        nodes = nodes[:top_k]
        node_ids = {n["id"] for n in nodes}
        edges = [e for e in edges if e["target"] in node_ids]

        return {"nodes": nodes, "edges": edges}


def get_knowledge_related_alarm_ids(knowledge_id: str) -> List[str]:
    with _conn() as conn:
        rows = conn.execute(
            """SELECT DISTINCT alarm_id FROM knowledge_references
               WHERE knowledge_id = ? AND source_type = 'agent_decision' AND alarm_id IS NOT NULL
               ORDER BY created_at DESC""",
            (knowledge_id,),
        ).fetchall()
        return [r["alarm_id"] for r in rows if r["alarm_id"]]


def get_knowledge_ids_cited_by_alarm(alarm_id: str) -> List[str]:
    with _conn() as conn:
        rows = conn.execute(
            """SELECT DISTINCT knowledge_id FROM knowledge_references
               WHERE alarm_id = ? AND source_type = 'agent_decision'
               ORDER BY created_at DESC""",
            (alarm_id,),
        ).fetchall()
        return [r["knowledge_id"] for r in rows if r["knowledge_id"]]


def get_knowledge_items_by_ids(ids: List[str]) -> List[Dict[str, Any]]:
    if not ids:
        return []
    with _conn() as conn:
        placeholders = ",".join("?" * len(ids))
        rows = conn.execute(
            f"SELECT id, category, data, reference_count FROM knowledge_items WHERE id IN ({placeholders})",
            tuple(ids),
        ).fetchall()
        by_id = {}
        for row in rows:
            item = json.loads(row["data"])
            item["id"] = row["id"]
            item["category"] = row["category"]
            item["reference_count"] = row["reference_count"] or 0
            by_id[row["id"]] = item
        return [by_id[kid] for kid in ids if kid in by_id]


def get_knowledge_citations(knowledge_id: str) -> Dict[str, Any]:
    with _conn() as conn:
        refs = conn.execute(
            """SELECT knowledge_id, source_type, source_id, alarm_id,
                      MAX(created_at) AS created_at
               FROM knowledge_references
               WHERE knowledge_id = ?
               GROUP BY source_type, source_id, alarm_id
               ORDER BY created_at DESC""",
            (knowledge_id,),
        ).fetchall()

        total = len(refs)
        citations = []
        for ref in refs:
            citation: Dict[str, Any] = {
                "source_type": ref["source_type"],
                "source_id": ref["source_id"],
                "alarm_id": ref["alarm_id"],
                "created_at": ref["created_at"],
            }
            if ref["source_type"] == "agent_decision" and ref["alarm_id"]:
                decision_row = conn.execute(
                    "SELECT action, confidence, source FROM agent_decisions WHERE id = ?",
                    (ref["source_id"],),
                ).fetchone()
                if decision_row:
                    citation["action"] = decision_row["action"]
                    citation["confidence"] = decision_row["confidence"]
                    citation["decision_source"] = decision_row["source"]
            citations.append(citation)

        return {"total": total, "citations": citations[:20]}


def get_knowledge_stats() -> Dict[str, Any]:
    with _conn() as conn:
        total = conn.execute("SELECT COUNT(*) FROM knowledge_items").fetchone()[0]
        total_refs = conn.execute("SELECT COALESCE(SUM(reference_count), 0) FROM knowledge_items").fetchone()[0]
        covered = conn.execute(
            "SELECT COUNT(DISTINCT category) FROM knowledge_items WHERE reference_count > 0"
        ).fetchone()[0]
        total_categories = conn.execute("SELECT COUNT(DISTINCT category) FROM knowledge_items").fetchone()[0]
        return {
            "total": total,
            "total_references": total_refs,
            "covered_categories": covered,
            "total_categories": total_categories,
        }


def get_today_agent_tool_refs() -> int:
    """Count today's agent decisions that used search_knowledge tool."""
    today = datetime.now().strftime("%Y-%m-%d")
    with _conn() as conn:
        return conn.execute(
            "SELECT COUNT(*) FROM agent_decisions WHERE created_at LIKE ? AND tool_calls LIKE '%search_knowledge%'",
            (f"{today}%",),
        ).fetchone()[0]


# ---------------------------------------------------------------------------
# Agent decisions
# ---------------------------------------------------------------------------

def save_agent_decision(decision: Dict[str, Any]) -> None:
    with _conn() as conn:
        conn.execute("""
            INSERT INTO agent_decisions
            (id, alarm_id, source, action, confidence, reasoning, tool_calls, reasoning_steps, agent_id, sub_decisions, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            decision["id"],
            decision["alarm_id"],
            decision["source"],
            decision["action"],
            decision.get("confidence"),
            decision.get("reasoning"),
            json.dumps(decision.get("tool_calls", []), ensure_ascii=False),
            json.dumps(decision.get("reasoning_steps", []), ensure_ascii=False),
            decision.get("agent_id", ""),
            json.dumps(decision.get("sub_decisions", []), ensure_ascii=False),
            decision["created_at"],
        ))


def get_decisions_by_alarm(alarm_id: str) -> List[Dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT * FROM agent_decisions WHERE alarm_id = ? ORDER BY created_at",
            (alarm_id,)
        ).fetchall()
        result = []
        for row in rows:
            d = dict(row)
            d["tool_calls"] = json.loads(d["tool_calls"]) if d.get("tool_calls") else []
            d["reasoning_steps"] = json.loads(d["reasoning_steps"]) if d.get("reasoning_steps") else []
            d["sub_decisions"] = json.loads(d["sub_decisions"]) if d.get("sub_decisions") else []
            result.append(d)
        return result


def update_decision_human_action(decision_id: str, human_action: str, human_notes: Optional[str] = None) -> None:
    with _conn() as conn:
        conn.execute(
            "UPDATE agent_decisions SET human_action = ?, human_notes = ? WHERE id = ?",
            (human_action, human_notes, decision_id),
        )


def get_agent_stats() -> Dict[str, Any]:
    with _conn() as conn:
        today = datetime.now().strftime("%Y-%m-%d")

        row = conn.execute("""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN source = 'rule' THEN 1 ELSE 0 END) AS rule_count,
                SUM(CASE WHEN source = 'ai' THEN 1 ELSE 0 END) AS ai_count,
                COALESCE(AVG(confidence), 0) AS avg_c
            FROM agent_decisions WHERE created_at LIKE ?
        """, (f"{today}%",)).fetchone()

        overrides = conn.execute("""
            SELECT
                SUM(CASE WHEN status = '未确认' AND decided_by = 'agent' AND agent_action = 'escalate' THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN decided_by = 'human' AND status = '已确认' THEN 1 ELSE 0 END) AS approved,
                SUM(CASE WHEN decided_by = 'human' AND status = '已驳回' THEN 1 ELSE 0 END) AS overridden,
                SUM(CASE WHEN status = '已忽略' THEN 1 ELSE 0 END) AS dismissed
            FROM alert_overrides
        """).fetchone()

        by_agent_rows = conn.execute(
            "SELECT agent_id, COUNT(*) as n FROM agent_decisions WHERE created_at LIKE ? GROUP BY agent_id",
            (f"{today}%",)
        ).fetchall()
        by_agent = {r["agent_id"]: r["n"] for r in by_agent_rows}

        return {
            "today_total": row["total"],
            "pending_review": overrides["pending"] or 0,
            "approved": overrides["approved"] or 0,
            "overridden": overrides["overridden"] or 0,
            "dismissed": overrides["dismissed"] or 0,
            "rule_count": row["rule_count"] or 0,
            "ai_count": row["ai_count"] or 0,
            "avg_confidence": round(row["avg_c"] or 0, 2),
            "by_agent": by_agent,
        }


def get_agent_metrics_counts() -> Dict[str, int]:
    """Return per-agent today decision counts, keyed by agent_id."""
    today = datetime.now().strftime("%Y-%m-%d")
    with _conn() as conn:
        rows = conn.execute(
            "SELECT agent_id, COUNT(*) as n FROM agent_decisions "
            "WHERE agent_id != 'legacy' AND created_at LIKE ? GROUP BY agent_id",
            (f"{today}%",),
        ).fetchall()
    return {r["agent_id"]: r["n"] for r in rows}


# ---------------------------------------------------------------------------
# Conversations & messages
# ---------------------------------------------------------------------------

def save_conversation(data: Dict[str, Any]) -> None:
    now = datetime.now().isoformat()
    with _conn() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO conversations (id, role, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (data["id"], data["role"], data["title"], data.get("created_at", now), now),
        )


def get_conversations(role: str = None) -> List[Dict[str, Any]]:
    with _conn() as conn:
        if role:
            rows = conn.execute(
                "SELECT * FROM conversations WHERE role = ? ORDER BY updated_at DESC", (role,)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM conversations ORDER BY updated_at DESC").fetchall()
        return [dict(r) for r in rows]


def get_conversation(conv_id: str) -> Optional[Dict[str, Any]]:
    with _conn() as conn:
        row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone()
        return dict(row) if row else None


def delete_conversation(conv_id: str) -> None:
    with _conn() as conn:
        conn.execute("DELETE FROM messages WHERE conversation_id = ?", (conv_id,))
        conn.execute("DELETE FROM conversations WHERE id = ?", (conv_id,))


def save_message(data: Dict[str, Any]) -> None:
    with _conn() as conn:
        conn.execute(
            "INSERT INTO messages (id, conversation_id, role, content, image_url, cited_knowledge, tool_calls, audio_base64, audio_format, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                data["id"],
                data["conversation_id"],
                data["role"],
                data["content"],
                data.get("image_url"),
                json.dumps(data["cited_knowledge"], ensure_ascii=False) if data.get("cited_knowledge") else None,
                json.dumps(data["tool_calls"], ensure_ascii=False) if data.get("tool_calls") else None,
                data.get("audio_base64"),
                data.get("audio_format"),
                data.get("created_at", datetime.now().isoformat()),
            ),
        )
        conn.execute(
            "UPDATE conversations SET updated_at = ? WHERE id = ?",
            (datetime.now().isoformat(), data["conversation_id"]),
        )


def get_messages(conv_id: str) -> List[Dict[str, Any]]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at", (conv_id,)
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            if d.get("cited_knowledge"):
                d["cited_knowledge"] = json.loads(d["cited_knowledge"])
            if d.get("tool_calls"):
                d["tool_calls"] = json.loads(d["tool_calls"])
            result.append(d)
        return result


def get_message_audio(message_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve audio data for a specific message."""
    with _conn() as conn:
        row = conn.execute(
            "SELECT audio_base64, audio_format FROM messages WHERE id = ?",
            (message_id,)
        ).fetchone()
        if row:
            return {"audio_base64": row["audio_base64"], "audio_format": row["audio_format"]}
        return None
