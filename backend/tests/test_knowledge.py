"""Unit tests for RAG knowledge module: chunker, embedding, vector_store."""
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from domain.knowledge.chunker import chunk_knowledge_item, Chunk, _build_text_for_category, _split_text


SAMPLE_DEVICE = {
    "id": "DEV-001",
    "title": "K100+200 上行线 P60 钢轨",
    "category": "轨道设备",
    "location": "K100+200 上行线",
    "model": "P60 钢轨",
    "manufacturer": "鞍钢",
    "status": "正常",
    "tags": ["钢轨", "P60", "上行线"],
    "description": "P60 钢轨，全长 25m，采用 60kg/m 规格，适用于高速铁路正线。最近一次探伤检测于 2022-09 完成，未发现裂纹。"
}

SAMPLE_CASE = {
    "id": "CASE-001",
    "title": "2024-03 上行线 K125 大型落石事件",
    "category": "异物事件",
    "location": "K125+300 上行线",
    "event_date": "2024-03-15",
    "alarm_level": "紧急告警",
    "foreign_body": "落石",
    "size": "40cm×30cm×20cm",
    "confidence": 0.978,
    "status": "已处置",
    "tags": ["落石", "紧急", "已处置"],
    "description": "暴雨后山体滑坡导致大型落石侵入轨道。系统检测置信度 0.978，触发紧急告警。调度中心 3 分钟内完成封锁，工班 15 分钟到达现场清理。未造成行车事故。"
}


class TestChunker:
    def test_build_text_for_device(self):
        text = _build_text_for_category(SAMPLE_DEVICE, "devices")
        assert "K100+200 上行线 P60 钢轨" in text
        assert "P60 钢轨，全长 25m" in text
        assert "标签: 钢轨, P60, 上行线" in text
        assert "位置: K100+200 上行线" in text
        assert "型号: P60 钢轨" in text

    def test_build_text_for_case(self):
        text = _build_text_for_category(SAMPLE_CASE, "cases")
        assert "2024-03 上行线 K125 大型落石事件" in text
        assert "位置: K125+300 上行线" in text
        assert "异物类型: 落石" in text
        assert "告警等级: 紧急告警" in text

    def test_chunk_short_text_no_split(self):
        chunks = chunk_knowledge_item(SAMPLE_DEVICE, "devices")
        assert len(chunks) >= 1
        assert all(isinstance(c, Chunk) for c in chunks)
        assert all(c.knowledge_id == "DEV-001" for c in chunks)
        assert all(c.category == "devices" for c in chunks)

    def test_chunk_case_item(self):
        chunks = chunk_knowledge_item(SAMPLE_CASE, "cases")
        assert len(chunks) >= 1
        assert chunks[0].metadata["title"] == "2024-03 上行线 K125 大型落石事件"

    def test_chunk_empty_item(self):
        empty_item = {"id": "EMPTY-001"}
        chunks = chunk_knowledge_item(empty_item, "devices")
        assert len(chunks) == 0

    def test_split_text_short(self):
        text = "短文本不切分"
        result = _split_text(text)
        assert result == [text]

    def test_split_text_long(self):
        text = "A" * 600
        result = _split_text(text, chunk_size=500, overlap=50)
        assert len(result) >= 1
        assert all(len(chunk) <= 500 for chunk in result)


class TestEmbedding:
    @pytest.mark.asyncio
    async def test_ollama_provider_embed(self):
        from domain.knowledge.embedding import OllamaProvider

        mock_response = MagicMock()
        mock_response.json.return_value = {"embeddings": [[0.1, 0.2, 0.3]]}
        mock_response.raise_for_status = MagicMock()

        with patch("httpx.AsyncClient") as mock_client_cls:
            mock_client = AsyncMock()
            mock_client.post = AsyncMock(return_value=mock_response)
            mock_client.__aenter__ = AsyncMock(return_value=mock_client)
            mock_client.__aexit__ = AsyncMock(return_value=None)
            mock_client_cls.return_value = mock_client

            provider = OllamaProvider(url="http://localhost:11434", model="test-model")
            result = await provider.embed(["test text"])

            assert len(result) == 1
            assert result[0] == [0.1, 0.2, 0.3]
            mock_client.post.assert_called_once()

    @pytest.mark.asyncio
    async def test_dashscope_provider_embed(self):
        from domain.knowledge.embedding import DashScopeProvider

        mock_client = MagicMock()
        mock_response = MagicMock()
        mock_item = MagicMock(embedding=[0.4, 0.5, 0.6])
        mock_response.data = [mock_item]
        mock_client.embeddings.create = AsyncMock(return_value=mock_response)

        provider = DashScopeProvider(client=mock_client, model="text-embedding-v3")
        result = await provider.embed(["test text"])

        assert len(result) == 1
        assert result[0] == [0.4, 0.5, 0.6]

    @pytest.mark.asyncio
    async def test_embedding_service_fallback(self):
        from domain.knowledge.embedding import EmbeddingService

        primary = MagicMock()
        primary.is_available = AsyncMock(return_value=False)

        fallback = MagicMock()
        fallback.is_available = AsyncMock(return_value=True)
        fallback.embed = AsyncMock(return_value=[[0.1, 0.2]])

        service = EmbeddingService(primary=primary, fallback=fallback)
        success = await service.initialize()

        assert success is True
        assert service._active_provider == fallback

    @pytest.mark.asyncio
    async def test_embedding_service_no_provider(self):
        from domain.knowledge.embedding import EmbeddingService

        primary = MagicMock()
        primary.is_available = AsyncMock(return_value=False)

        service = EmbeddingService(primary=primary, fallback=None)
        success = await service.initialize()

        assert success is False
        assert service.available is False


class TestVectorStore:
    @pytest.mark.asyncio
    async def test_vector_store_init(self, tmp_path):
        from domain.knowledge.vector_store import KnowledgeVectorStore
        from domain.knowledge.embedding import EmbeddingService

        mock_provider = MagicMock()
        mock_provider.embed = AsyncMock(return_value=[[0.1, 0.2, 0.3]])

        service = EmbeddingService(primary=mock_provider)
        service._active_provider = mock_provider

        db_path = str(tmp_path / "test_chroma")
        store = KnowledgeVectorStore(service, db_path=db_path)

        assert store.count() == 0

    @pytest.mark.asyncio
    async def test_vector_store_index_and_search(self, tmp_path):
        from domain.knowledge.vector_store import KnowledgeVectorStore
        from domain.knowledge.embedding import EmbeddingService

        mock_provider = MagicMock()
        mock_provider.embed = AsyncMock(return_value=[
            [0.1, 0.2, 0.3],
            [0.4, 0.5, 0.6],
        ])

        service = EmbeddingService(primary=mock_provider)
        service._active_provider = mock_provider

        db_path = str(tmp_path / "test_chroma")
        store = KnowledgeVectorStore(service, db_path=db_path)

        items = [SAMPLE_DEVICE, SAMPLE_CASE]
        indexed = await store.index_knowledge_items(items)

        assert indexed > 0
        assert store.count() > 0

        mock_provider.embed = AsyncMock(return_value=[[0.1, 0.2, 0.3]])
        results = await store.search("钢轨", top_k=2)
        assert isinstance(results, list)

    @pytest.mark.asyncio
    async def test_vector_store_incremental_index(self, tmp_path):
        from domain.knowledge.vector_store import KnowledgeVectorStore
        from domain.knowledge.embedding import EmbeddingService

        mock_provider = MagicMock()
        mock_provider.embed = AsyncMock(return_value=[[0.1, 0.2, 0.3]])

        service = EmbeddingService(primary=mock_provider)
        service._active_provider = mock_provider

        db_path = str(tmp_path / "test_chroma")
        store = KnowledgeVectorStore(service, db_path=db_path)

        items = [SAMPLE_DEVICE]
        await store.index_knowledge_items(items)
        initial_count = store.count()

        mock_provider.embed = AsyncMock(return_value=[[0.1, 0.2, 0.3]])
        await store.index_knowledge_items(items)
        assert store.count() == initial_count

    @pytest.mark.asyncio
    async def test_vector_store_delete(self, tmp_path):
        from domain.knowledge.vector_store import KnowledgeVectorStore
        from domain.knowledge.embedding import EmbeddingService

        mock_provider = MagicMock()
        mock_provider.embed = AsyncMock(return_value=[[0.1, 0.2, 0.3]])

        service = EmbeddingService(primary=mock_provider)
        service._active_provider = mock_provider

        db_path = str(tmp_path / "test_chroma")
        store = KnowledgeVectorStore(service, db_path=db_path)

        items = [SAMPLE_DEVICE]
        await store.index_knowledge_items(items)
        assert store.count() > 0

        store.delete("DEV-001")
        assert store.count() == 0


class TestDBIntegration:
    def test_get_all_knowledge_flat(self, db_module):
        db_module.seed_initial_data()
        items = db_module.get_all_knowledge_flat()

        assert isinstance(items, list)
        assert len(items) > 0
        assert all("bucket" in item for item in items)
        assert all("id" in item for item in items)
