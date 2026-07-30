"""知识库路由：查询 / 语义搜索 / 统计 / 邻居 / 引用 / CRUD / 文档上传 / 预览。"""
import logging
import os
import uuid
from typing import Dict

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import HTMLResponse

import db
from models import KnowledgeCollection
from storage.knowledge_repository import knowledge_repo

logger = logging.getLogger(__name__)

router = APIRouter()

KNOWLEDGE_CATEGORIES = ("devices", "repairs", "regulations", "cases")
KNOWLEDGE_ID_PREFIX = {"devices": "DEV", "repairs": "RPR", "regulations": "REG", "cases": "CASE"}

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.get("/api/knowledge", response_model=KnowledgeCollection)
def get_knowledge():
    return knowledge_repo.get_all()


@router.get("/api/knowledge/search")
async def search_knowledge(q: str, category: str = None, top_k: int = 10):
    """Semantic search over knowledge base via vector store, with keyword fallback."""
    try:
        from domain.knowledge.vector_store import vector_store

        if vector_store:
            results = await vector_store.search(q, top_k=top_k * 2, category=category)
            # Deduplicate: multiple chunks may come from same knowledge item
            seen_ids = []
            score_map = {}
            for r in results:
                sid = r.get("source", "")
                if sid and sid not in seen_ids:
                    seen_ids.append(sid)
                    score_map[sid] = r.get("score", 0)
                if len(seen_ids) >= top_k:
                    break
            # Enrich with full knowledge item data
            full_items = db.get_knowledge_items_by_ids(seen_ids)
            for item in full_items:
                item["_search_score"] = score_map.get(item["id"], 0)
            return {"source": "vector", "items": full_items}
    except ImportError:
        pass

    all_knowledge = db.get_all_knowledge()
    items = []
    q_lower = q.lower()
    for cat, entries in all_knowledge.items():
        if category and cat != category:
            continue
        for entry in entries:
            title = entry.get("title", "")
            desc = entry.get("description", "")
            tags = entry.get("tags", [])
            if q_lower in title.lower() or q_lower in desc.lower() or any(q_lower in t.lower() for t in tags):
                items.append(entry)
                if len(items) >= top_k:
                    break
        if len(items) >= top_k:
            break
    return {"source": "keyword", "items": items}


@router.get("/api/knowledge/stats")
def get_knowledge_stats():
    """Knowledge base aggregate statistics."""
    stats = db.get_knowledge_stats()
    stats["today_agent_refs"] = db.get_today_agent_tool_refs()
    return stats


@router.get("/api/knowledge/{knowledge_id}/neighbors")
def get_knowledge_neighbors(knowledge_id: str, top_k: int = 8):
    """Return knowledge items directly connected to the given item."""
    return db.get_knowledge_neighbors(knowledge_id, top_k)


@router.get("/api/knowledge/{knowledge_id}/citations")
def get_knowledge_citations(knowledge_id: str):
    """Return Agent/chat decisions that cited this knowledge item."""
    return db.get_knowledge_citations(knowledge_id)


@router.get("/api/knowledge/{knowledge_id}/related-alerts")
def get_knowledge_related_alerts(knowledge_id: str):
    """Return alerts that cited this knowledge item via Agent decision.

    Response shape: {items: [{alarm_id, alarm_level, device_name,
    install_position, foreign_body_type, action, confidence, created_at}]}.
    """
    alarm_ids = db.get_knowledge_related_alarm_ids(knowledge_id)
    if not alarm_ids:
        return {"items": []}

    from storage.repository import detection_repo

    all_events = detection_repo.get_all_with_agent()
    alarm_id_set = set(alarm_ids)
    matched = [e for e in all_events if e.get("alarm_id") in alarm_id_set]

    items = []
    for event in matched:
        items.append({
            "alarm_id": event.get("alarm_id"),
            "alarm_level": event.get("alarm_level"),
            "device_name": event.get("device_name"),
            "install_position": event.get("install_position"),
            "foreign_body_type": event.get("foreign_body_type"),
            "action": event.get("agent_action"),
            "confidence": event.get("confidence"),
            "created_at": event.get("server_time"),
        })

    items.sort(key=lambda x: x.get("created_at") or "", reverse=True)
    return {"items": items}


async def _reindex_knowledge_item(item: Dict) -> None:
    """Re-index a single knowledge item in the vector store (delete old chunks + index new).

    Silently skips when the vector store is unavailable (e.g. chromadb not installed).
    """
    try:
        from domain.knowledge.vector_store import vector_store
        if vector_store:
            vector_store.delete(item["id"])
            await vector_store.index_knowledge_items([item])
    except ImportError:
        pass
    except Exception as e:
        logger.warning("向量重索引失败 knowledge_id=%s: %s", item.get("id"), e)


def _delete_knowledge_vectors(knowledge_id: str) -> None:
    """Delete vector chunks for a knowledge item, silently skipping if store unavailable."""
    try:
        from domain.knowledge.vector_store import vector_store
        if vector_store:
            vector_store.delete(knowledge_id)
    except ImportError:
        pass
    except Exception as e:
        logger.warning("向量删除失败 knowledge_id=%s: %s", knowledge_id, e)


@router.post("/api/knowledge", status_code=201)
async def create_knowledge_item(payload: Dict):
    """Create a knowledge item. ID is auto-generated with a category prefix."""
    category = payload.get("category", "")
    item = payload.get("item")
    if category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"category 必须是 {KNOWLEDGE_CATEGORIES} 之一")
    if not isinstance(item, dict) or not item.get("title"):
        raise HTTPException(status_code=422, detail="item.title 必填")

    item["id"] = f"{KNOWLEDGE_ID_PREFIX[category]}-{uuid.uuid4().hex[:8].upper()}"
    item.setdefault("category", category)
    item.setdefault("description", "")
    item.setdefault("tags", [])
    item.setdefault("status", "正常")
    db.save_knowledge_item(item, bucket=category)
    await _reindex_knowledge_item(item)
    logger.info("知识条目已创建 id=%s category=%s", item["id"], category)
    return item


@router.put("/api/knowledge/{knowledge_id}")
async def update_knowledge_item(knowledge_id: str, payload: Dict):
    """Update an existing knowledge item and re-index its vectors."""
    existing = db.get_knowledge_item(knowledge_id)
    if existing is None:
        raise HTTPException(status_code=404, detail=f"knowledge_id '{knowledge_id}' 不存在")

    category = payload.get("category", existing.get("bucket", ""))
    if category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"category 必须是 {KNOWLEDGE_CATEGORIES} 之一")
    item = payload.get("item")
    if not isinstance(item, dict) or not item.get("title"):
        raise HTTPException(status_code=422, detail="item.title 必填")

    item["id"] = knowledge_id
    item.setdefault("category", existing.get("category") or category)
    item.setdefault("tags", [])
    item.setdefault("status", "正常")
    db.save_knowledge_item(item, bucket=category)
    await _reindex_knowledge_item(item)
    logger.info("知识条目已更新 id=%s category=%s", knowledge_id, category)
    return item


@router.delete("/api/knowledge/{knowledge_id}", status_code=204)
def delete_knowledge_item(knowledge_id: str):
    """Delete a knowledge item from SQLite, vector store, and reference logs."""
    deleted = db.delete_knowledge_item(knowledge_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"knowledge_id '{knowledge_id}' 不存在")
    _delete_knowledge_vectors(knowledge_id)
    logger.info("知识条目已删除 id=%s", knowledge_id)
    return None


@router.post("/api/knowledge/upload", status_code=201)
async def upload_knowledge_document(
    file: UploadFile = File(...),
    category: str = Form(...),
    title: str = Form(default=""),
):
    """Upload a document (TXT/MD/DOCX), extract text, and create a knowledge item.

    The extracted full text is stored in the item's ``description`` field and
    indexed into the vector store for semantic search.
    """
    if category not in KNOWLEDGE_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"category 必须是 {KNOWLEDGE_CATEGORIES} 之一")

    from domain.knowledge.doc_parser import parse_document

    content = await file.read()
    filename = file.filename or "unnamed"
    try:
        text = parse_document(filename, content)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    doc_title = title.strip() or filename.rsplit(".", 1)[0]
    item_id = f"{KNOWLEDGE_ID_PREFIX[category]}-{uuid.uuid4().hex[:8].upper()}"

    # Save raw file for preview
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"
    saved_filename = f"{item_id}.{ext}"
    saved_path = os.path.join(UPLOAD_DIR, saved_filename)
    with open(saved_path, "wb") as f:
        f.write(content)

    item = {
        "id": item_id,
        "title": doc_title,
        "category": category,
        "description": text,
        "tags": [],
        "status": "正常",
        "source_file": filename,
        "saved_file": saved_filename,
    }
    db.save_knowledge_item(item, bucket=category)
    await _reindex_knowledge_item(item)
    logger.info("文档已上传入库 id=%s file=%s category=%s chars=%d",
                item_id, filename, category, len(text))
    return item


@router.get("/api/knowledge/{knowledge_id}/preview", response_class=HTMLResponse)
async def preview_knowledge_document(knowledge_id: str):
    """Return an HTML preview of the uploaded document."""
    item = db.get_knowledge_item(knowledge_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"knowledge_id '{knowledge_id}' 不存在")

    saved_file = item.get("saved_file") or item.get("source_file", "")
    if not saved_file:
        raise HTTPException(status_code=404, detail="无关联的原始文档")

    file_path = os.path.join(UPLOAD_DIR, saved_file)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="原始文档文件未找到")

    ext = saved_file.rsplit(".", 1)[-1].lower() if "." in saved_file else ""

    if ext == "docx":
        from domain.knowledge.doc_parser import docx_to_html
        with open(file_path, "rb") as f:
            content = f.read()
        return HTMLResponse(content=docx_to_html(content))
    else:
        with open(file_path, "rb") as f:
            raw = f.read()
        from domain.knowledge.doc_parser import parse_txt
        text = parse_txt(raw)
        html = (
            "<!DOCTYPE html><html><head><meta charset='utf-8'>"
            "<style>"
            "body { font-family: 'SimSun', 'STSong', serif; font-size: 12pt; "
            "line-height: 1.8; max-width: 210mm; margin: 20mm auto; padding: 0 15mm; "
            "color: #1a1a1a; white-space: pre-wrap; word-wrap: break-word; }"
            "</style></head><body>"
        )
        html += text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        html += "</body></html>"
        return HTMLResponse(content=html)
