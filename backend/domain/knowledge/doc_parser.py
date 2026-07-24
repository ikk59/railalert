"""Document parsers for knowledge base upload: TXT / Markdown / DOCX → plain text."""
import io
import logging

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = {".txt", ".md", ".markdown", ".docx"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


def parse_txt(content: bytes) -> str:
    """Decode plain text / markdown content, trying UTF-8 then GBK."""
    for encoding in ("utf-8", "gbk"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    return content.decode("utf-8", errors="replace")


def parse_docx(content: bytes) -> str:
    """Extract paragraph text from a .docx file."""
    import docx

    doc = docx.Document(io.BytesIO(content))
    paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    return "\n".join(paragraphs)


def parse_document(filename: str, content: bytes) -> str:
    """Parse an uploaded document into plain text.

    Raises ValueError for unsupported formats or empty content.
    """
    if len(content) > MAX_FILE_SIZE:
        raise ValueError(f"文件超过大小限制（{MAX_FILE_SIZE // 1024 // 1024} MB）")

    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"不支持的格式 '{ext}'，支持：{', '.join(sorted(SUPPORTED_EXTENSIONS))}")

    if ext == ".docx":
        text = parse_docx(content)
    else:
        text = parse_txt(content)

    if not text.strip():
        raise ValueError("文档内容为空")
    return text
