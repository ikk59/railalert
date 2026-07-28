import sqlite3
import json
import os
from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(__file__), "data.db"))

# Seed data lives inside the backend so it deploys self-contained (no frontend coupling).
_SEED_DIR = os.path.join(os.path.dirname(__file__), "data", "seed")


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
        conn.commit()
    finally:
        conn.close()


def _migrate_alert_overrides(conn):
    """Add Agent-related columns to alert_overrides if not exist."""
    cursor = conn.execute("PRAGMA table_info(alert_overrides)")
    existing_columns = {row["name"] for row in cursor.fetchall()}
    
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
        if col_name not in existing_columns:
            conn.execute(f"ALTER TABLE alert_overrides ADD COLUMN {col_name} {col_type}")


def _migrate_agent_decisions(conn):
    """Add tool_calls and reasoning_steps columns to agent_decisions if not exist."""
    cursor = conn.execute("PRAGMA table_info(agent_decisions)")
    existing_columns = {row["name"] for row in cursor.fetchall()}
    
    migrations = [
        ("tool_calls", "TEXT"),
        ("reasoning_steps", "TEXT"),
    ]
    
    for col_name, col_type in migrations:
        if col_name not in existing_columns:
            conn.execute(f"ALTER TABLE agent_decisions ADD COLUMN {col_name} {col_type}")


def _migrate_agent_decisions_v2(conn):
    """Add agent_id and sub_decisions columns for multi-agent orchestrator."""
    cursor = conn.execute("PRAGMA table_info(agent_decisions)")
    existing_columns = {row["name"] for row in cursor.fetchall()}

    migrations = [
        ("agent_id", "TEXT DEFAULT 'legacy'"),
        ("sub_decisions", "TEXT DEFAULT '[]'"),
    ]

    for col_name, col_type in migrations:
        if col_name not in existing_columns:
            conn.execute(f"ALTER TABLE agent_decisions ADD COLUMN {col_name} {col_type}")

    conn.execute(
        "UPDATE agent_decisions SET agent_id = 'legacy' WHERE agent_id IS NULL"
    )
    conn.execute(
        "UPDATE agent_decisions SET sub_decisions = '[]' WHERE sub_decisions IS NULL"
    )


def _migrate_knowledge_items(conn):
    """Add reference_count column to knowledge_items if not exist."""
    cursor = conn.execute("PRAGMA table_info(knowledge_items)")
    existing_columns = {row["name"] for row in cursor.fetchall()}
    if "reference_count" not in existing_columns:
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


_ensure_table()


def _read_seed_json(filename: str) -> Any:
    path = os.path.join(_SEED_DIR, filename)
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def _shift_date(value: str, offset_days: int) -> str:
    """Shift a date string by ``offset_days``, preserving the original format.

    Supports both ``YYYY-MM-DD HH:MM`` and ``YYYY-MM-DD`` (optionally with seconds).
    Returns the original value unchanged if it cannot be parsed.
    """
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
    """Compute day offset so the earliest planned_start lands ~2 days ago.

    Returns 0 if no parseable date is found.
    """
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
    """Seed inspections and knowledge tables from bundled seed JSON if empty.

    Inspection date fields are shifted so the data appears recent (relative to
    today) rather than frozen at the original JSON's hardcoded dates.
    """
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


def get_max_alarm_id_number() -> int:
    """Return the highest numeric suffix of any ``ALM-NNNNNN`` alarm_id in the table."""
    conn = _get_conn()
    try:
        rows = conn.execute("SELECT data FROM detections").fetchall()
        max_num = 0
        for row in rows:
            try:
                item = json.loads(row["data"])
                aid = item.get("alarm_id", "")
                if isinstance(aid, str) and aid.startswith("ALM-"):
                    num = int(aid.split("-", 1)[1])
                    if num > max_num:
                        max_num = num
            except (json.JSONDecodeError, ValueError, IndexError):
                continue
        return max_num
    finally:
        conn.close()


def set_alert_override(alarm_id: str, status: str) -> None:
    """Upsert a status override, preserving existing agent/human columns."""
    conn = _get_conn()
    try:
        conn.execute("""
            INSERT INTO alert_overrides (alarm_id, status, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(alarm_id) DO UPDATE SET
                status = excluded.status,
                updated_at = excluded.updated_at
        """, (alarm_id, status, datetime.now().isoformat()))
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


def delete_knowledge_item(knowledge_id: str) -> bool:
    """Delete a knowledge item and its reference logs. Returns True if a row was deleted."""
    conn = _get_conn()
    try:
        cursor = conn.execute("DELETE FROM knowledge_items WHERE id = ?", (knowledge_id,))
        conn.execute("DELETE FROM knowledge_references WHERE knowledge_id = ?", (knowledge_id,))
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()


def get_knowledge_item(knowledge_id: str) -> Optional[Dict[str, Any]]:
    """Return a single knowledge item with its storage bucket, or None."""
    conn = _get_conn()
    try:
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
    finally:
        conn.close()


def get_all_knowledge() -> Dict[str, List[Dict[str, Any]]]:
    categories = ["devices", "repairs", "regulations", "cases"]
    result = {cat: [] for cat in categories}
    conn = _get_conn()
    try:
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
    finally:
        conn.close()


def get_all_knowledge_flat() -> List[Dict[str, Any]]:
    """Return all knowledge items as flat list with category field."""
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT category, data FROM knowledge_items ORDER BY created_at, id"
        ).fetchall()
        result = []
        for row in rows:
            item = json.loads(row["data"])
            item["bucket"] = row["category"]
            result.append(item)
        return result
    finally:
        conn.close()


def increment_knowledge_reference_counts(
    ids: List[str],
    source_type: Optional[str] = None,
    source_id: Optional[str] = None,
    alarm_id: Optional[str] = None,
) -> None:
    """Increment reference_count and optionally log to knowledge_references."""
    unique_ids = list(set(ids))
    if not unique_ids:
        return
    conn = _get_conn()
    try:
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
        conn.commit()
    finally:
        conn.close()


def get_knowledge_neighbors(knowledge_id: str, top_k: int = 8) -> Dict[str, Any]:
    """Return knowledge items directly connected to the given item."""
    conn = _get_conn()
    try:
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
    finally:
        conn.close()


def get_knowledge_related_alarm_ids(knowledge_id: str) -> List[str]:
    """Return distinct alarm_ids that cited this knowledge via agent_decision."""
    conn = _get_conn()
    try:
        rows = conn.execute(
            """SELECT DISTINCT alarm_id FROM knowledge_references
               WHERE knowledge_id = ? AND source_type = 'agent_decision' AND alarm_id IS NOT NULL
               ORDER BY created_at DESC""",
            (knowledge_id,),
        ).fetchall()
        return [r["alarm_id"] for r in rows if r["alarm_id"]]
    finally:
        conn.close()


def get_knowledge_ids_cited_by_alarm(alarm_id: str) -> List[str]:
    """Return distinct knowledge_ids cited by any agent_decision of this alarm."""
    conn = _get_conn()
    try:
        rows = conn.execute(
            """SELECT DISTINCT knowledge_id FROM knowledge_references
               WHERE alarm_id = ? AND source_type = 'agent_decision'
               ORDER BY created_at DESC""",
            (alarm_id,),
        ).fetchall()
        return [r["knowledge_id"] for r in rows if r["knowledge_id"]]
    finally:
        conn.close()


def get_knowledge_items_by_ids(ids: List[str]) -> List[Dict[str, Any]]:
    """Return full knowledge items for the given ids (preserves input order)."""
    if not ids:
        return []
    conn = _get_conn()
    try:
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
    finally:
        conn.close()


def get_knowledge_citations(knowledge_id: str) -> Dict[str, Any]:
    """Return Agent/chat decisions that cited this knowledge item."""
    conn = _get_conn()
    try:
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
    finally:
        conn.close()


def get_knowledge_stats() -> Dict[str, Any]:
    """Aggregate knowledge base statistics."""
    conn = _get_conn()
    try:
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
    finally:
        conn.close()


def set_agent_suggestion(alarm_id: str, action: str, confidence: float, reasoning: str, source: str) -> None:
    """Set Agent suggestion on an alert override (non-destructive upsert)."""
    conn = _get_conn()
    try:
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
        conn.commit()
    finally:
        conn.close()


def save_agent_decision(decision: Dict[str, Any]) -> None:
    """Save an Agent decision to agent_decisions table."""
    conn = _get_conn()
    try:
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
        conn.commit()
    finally:
        conn.close()


def get_decisions_by_alarm(alarm_id: str) -> List[Dict[str, Any]]:
    """Get all decisions for a specific alarm_id."""
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM agent_decisions WHERE alarm_id = ? ORDER BY created_at",
            (alarm_id,)
        ).fetchall()
        result = []
        for row in rows:
            d = dict(row)
            if d.get("tool_calls"):
                d["tool_calls"] = json.loads(d["tool_calls"])
            else:
                d["tool_calls"] = []
            if d.get("reasoning_steps"):
                d["reasoning_steps"] = json.loads(d["reasoning_steps"])
            else:
                d["reasoning_steps"] = []
            if d.get("sub_decisions"):
                d["sub_decisions"] = json.loads(d["sub_decisions"])
            else:
                d["sub_decisions"] = []
            result.append(d)
        return result
    finally:
        conn.close()


def update_decision_human_action(decision_id: str, human_action: str, human_notes: Optional[str] = None) -> None:
    """Update a decision with human action."""
    conn = _get_conn()
    try:
        conn.execute("""
            UPDATE agent_decisions 
            SET human_action = ?, human_notes = ?
            WHERE id = ?
        """, (human_action, human_notes, decision_id))
        conn.commit()
    finally:
        conn.close()


def get_alert_override_with_agent(alarm_id: str) -> Optional[Dict[str, Any]]:
    """Get alert override with Agent suggestion fields."""
    conn = _get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM alert_overrides WHERE alarm_id = ?", (alarm_id,)
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_all_overrides_with_agent() -> List[Dict[str, Any]]:
    """Get all alert overrides with Agent suggestion fields."""
    conn = _get_conn()
    try:
        rows = conn.execute("SELECT * FROM alert_overrides ORDER BY updated_at DESC").fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


def update_alert_review(alarm_id: str, status: str, notes: Optional[str] = None) -> None:
    """Update alert override with human review."""
    conn = _get_conn()
    try:
        conn.execute("""
            UPDATE alert_overrides 
            SET status = ?, notes = ?, resolved_at = ?, decided_by = 'human'
            WHERE alarm_id = ?
        """, (status, notes, datetime.now().isoformat(), alarm_id))
        conn.commit()
    finally:
        conn.close()


def get_agent_stats() -> Dict[str, Any]:
    """Get Agent statistics for today."""
    conn = _get_conn()
    try:
        today = datetime.now().strftime("%Y-%m-%d")
        
        total = conn.execute(
            "SELECT COUNT(*) as n FROM agent_decisions WHERE created_at LIKE ?",
            (f"{today}%",)
        ).fetchone()["n"]
        
        rule_count = conn.execute(
            "SELECT COUNT(*) as n FROM agent_decisions WHERE created_at LIKE ? AND source = 'rule'",
            (f"{today}%",)
        ).fetchone()["n"]
        
        ai_count = conn.execute(
            "SELECT COUNT(*) as n FROM agent_decisions WHERE created_at LIKE ? AND source = 'ai'",
            (f"{today}%",)
        ).fetchone()["n"]
        
        pending = conn.execute(
            "SELECT COUNT(*) as n FROM alert_overrides WHERE status = '未确认' AND decided_by = 'agent' AND agent_action = 'escalate'"
        ).fetchone()["n"]
        
        approved = conn.execute(
            "SELECT COUNT(*) as n FROM alert_overrides WHERE decided_by = 'human' AND status = '已确认'"
        ).fetchone()["n"]

        overridden = conn.execute(
            "SELECT COUNT(*) as n FROM alert_overrides WHERE decided_by = 'human' AND status = '已驳回'"
        ).fetchone()["n"]
        
        dismissed = conn.execute(
            "SELECT COUNT(*) as n FROM alert_overrides WHERE status = '已忽略'"
        ).fetchone()["n"]
        
        avg_conf = conn.execute(
            "SELECT AVG(confidence) as avg_c FROM agent_decisions WHERE created_at LIKE ?",
            (f"{today}%",)
        ).fetchone()["avg_c"] or 0
        
        by_agent_rows = conn.execute(
            "SELECT agent_id, COUNT(*) as n FROM agent_decisions WHERE created_at LIKE ? GROUP BY agent_id",
            (f"{today}%",)
        ).fetchall()
        by_agent = {row["agent_id"]: row["n"] for row in by_agent_rows}
        
        return {
            "today_total": total,
            "pending_review": pending,
            "approved": approved,
            "overridden": overridden,
            "dismissed": dismissed,
            "rule_count": rule_count,
            "ai_count": ai_count,
            "avg_confidence": round(avg_conf, 2),
            "by_agent": by_agent,
        }
    finally:
        conn.close()


def save_conversation(data: Dict[str, Any]) -> None:
    conn = _get_conn()
    try:
        now = datetime.now().isoformat()
        conn.execute(
            "INSERT OR REPLACE INTO conversations (id, role, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (data["id"], data["role"], data["title"], data.get("created_at", now), now),
        )
        conn.commit()
    finally:
        conn.close()


def get_conversations(role: str = None) -> List[Dict[str, Any]]:
    conn = _get_conn()
    try:
        if role:
            rows = conn.execute(
                "SELECT * FROM conversations WHERE role = ? ORDER BY updated_at DESC",
                (role,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM conversations ORDER BY updated_at DESC"
            ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_conversation(conv_id: str) -> Optional[Dict[str, Any]]:
    conn = _get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM conversations WHERE id = ?", (conv_id,)
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def delete_conversation(conv_id: str) -> None:
    conn = _get_conn()
    try:
        conn.execute("DELETE FROM messages WHERE conversation_id = ?", (conv_id,))
        conn.execute("DELETE FROM conversations WHERE id = ?", (conv_id,))
        conn.commit()
    finally:
        conn.close()


def save_message(data: Dict[str, Any]) -> None:
    conn = _get_conn()
    try:
        conn.execute(
            "INSERT INTO messages (id, conversation_id, role, content, image_url, cited_knowledge, tool_calls, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                data["id"],
                data["conversation_id"],
                data["role"],
                data["content"],
                data.get("image_url"),
                json.dumps(data["cited_knowledge"], ensure_ascii=False) if data.get("cited_knowledge") else None,
                json.dumps(data["tool_calls"], ensure_ascii=False) if data.get("tool_calls") else None,
                data.get("created_at", datetime.now().isoformat()),
            ),
        )
        conn.execute(
            "UPDATE conversations SET updated_at = ? WHERE id = ?",
            (datetime.now().isoformat(), data["conversation_id"]),
        )
        conn.commit()
    finally:
        conn.close()


def get_messages(conv_id: str) -> List[Dict[str, Any]]:
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at",
            (conv_id,),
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
    finally:
        conn.close()
