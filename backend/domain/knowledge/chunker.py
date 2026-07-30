"""Text chunker for knowledge items - splits into semantic chunks for embedding."""
import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

CHUNK_SIZE = 500
CHUNK_OVERLAP = 50
MIN_CHUNK_SIZE = 300


@dataclass
class Chunk:
    chunk_id: str
    text: str
    knowledge_id: str
    category: str
    metadata: Dict[str, Any]


def _build_text_for_category(item: Dict[str, Any], category: str) -> str:
    """Build semantic text from knowledge item based on category."""
    parts = []

    title = item.get("title", "")
    if title:
        parts.append(title)

    desc = item.get("description", "")
    if desc:
        parts.append(desc)

    tags = item.get("tags", [])
    if tags:
        parts.append("标签: " + ", ".join(tags))

    # Normalize Chinese labels to English keys for category-specific field extraction
    cat_key = category
    if category in ("轨道设备", "监测设备"):
        cat_key = "devices"
    elif category in ("轨道维修", "设备维修", "环境整治"):
        cat_key = "repairs"
    elif category in ("操作规程", "安全规范", "维护手册", "管理办法"):
        cat_key = "regulations"
    elif category == "异物事件":
        cat_key = "cases"

    if cat_key == "devices":
        location = item.get("location", "")
        model = item.get("model", "")
        status = item.get("status", "")
        if location:
            parts.append(f"位置: {location}")
        if model:
            parts.append(f"型号: {model}")
        if status:
            parts.append(f"状态: {status}")

    elif cat_key == "repairs":
        location = item.get("location", "")
        repair_type = item.get("type", "")
        executor = item.get("executor", "")
        repair_date = item.get("repair_date", "")
        if location:
            parts.append(f"位置: {location}")
        if repair_type:
            parts.append(f"类型: {repair_type}")
        if executor:
            parts.append(f"执行人: {executor}")
        if repair_date:
            parts.append(f"日期: {repair_date}")

    elif cat_key == "regulations":
        doc_type = item.get("doc_type", "")
        version = item.get("version", "")
        author = item.get("author", "")
        if doc_type:
            parts.append(f"文档类型: {doc_type}")
        if version:
            parts.append(f"版本: {version}")
        if author:
            parts.append(f"发布部门: {author}")

    elif cat_key == "cases":
        location = item.get("location", "")
        foreign_body = item.get("foreign_body", "")
        alarm_level = item.get("alarm_level", "")
        event_date = item.get("event_date", "")
        if location:
            parts.append(f"位置: {location}")
        if foreign_body:
            parts.append(f"异物类型: {foreign_body}")
        if alarm_level:
            parts.append(f"告警等级: {alarm_level}")
        if event_date:
            parts.append(f"事件日期: {event_date}")

    return "\n".join(parts)


def _split_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> List[str]:
    """Split text into chunks with overlap."""
    if len(text) <= MIN_CHUNK_SIZE:
        return [text]

    paragraphs = re.split(r'\n\s*\n', text)
    chunks = []
    current_chunk = ""

    for para in paragraphs:
        para = para.strip()
        if not para:
            continue

        if len(current_chunk) + len(para) + 1 <= chunk_size:
            current_chunk = f"{current_chunk}\n{para}".strip() if current_chunk else para
        else:
            if current_chunk:
                chunks.append(current_chunk)
            if len(para) > chunk_size:
                for i in range(0, len(para), chunk_size - overlap):
                    chunks.append(para[i:i + chunk_size])
            else:
                current_chunk = para

    if current_chunk:
        chunks.append(current_chunk)

    return chunks if chunks else [text]


def chunk_knowledge_item(item: Dict[str, Any], category: str) -> List[Chunk]:
    """Split a knowledge item into chunks."""
    knowledge_id = item.get("id", "unknown")
    text = _build_text_for_category(item, category)

    if not text.strip():
        return []

    text_chunks = _split_text(text)

    result = []
    for i, chunk_text in enumerate(text_chunks):
        chunk = Chunk(
            chunk_id=f"{knowledge_id}_chunk_{i}",
            text=chunk_text,
            knowledge_id=knowledge_id,
            category=category,
            metadata={
                "title": item.get("title", ""),
                "tags": item.get("tags", []),
            }
        )
        result.append(chunk)

    return result
