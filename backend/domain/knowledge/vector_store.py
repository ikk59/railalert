"""ChromaDB vector store for knowledge base semantic search."""
import asyncio
import logging
import os
from typing import Any, Dict, List, Optional

import chromadb

from domain.knowledge.chunker import Chunk, chunk_knowledge_item
from domain.knowledge.embedding import EmbeddingService

logger = logging.getLogger(__name__)

CHROMA_DB_PATH = os.getenv("CHROMA_DB_PATH", os.path.join(os.path.dirname(__file__), "..", "..", "data", "chroma_db"))
COLLECTION_NAME = "railway_knowledge"


class KnowledgeVectorStore:
    """Vector store for knowledge base using ChromaDB."""

    def __init__(self, embedding_service: EmbeddingService, db_path: str = CHROMA_DB_PATH):
        self._embedding_service = embedding_service
        self._client = chromadb.PersistentClient(path=db_path)
        self._collection = self._client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"}
        )
        logger.info("ChromaDB initialized at %s, collection: %s, count: %d",
                   db_path, COLLECTION_NAME, self._collection.count())

    async def index_knowledge_items(self, items: List[Dict[str, Any]]) -> int:
        """Index knowledge items into vector store. Returns count of newly indexed items."""
        existing_ids = set((await asyncio.to_thread(self._collection.get))["ids"])

        all_chunks: List[Chunk] = []
        for item in items:
            knowledge_id = item.get("id", "unknown")
            if knowledge_id in existing_ids:
                continue
            category = item.get("bucket") or item.get("category", "devices")
            chunks = chunk_knowledge_item(item, category)
            all_chunks.extend(chunks)

        if not all_chunks:
            logger.info("No new items to index")
            return 0

        texts = [chunk.text for chunk in all_chunks]
        embeddings = await self._embedding_service.embed(texts)

        ids = [chunk.chunk_id for chunk in all_chunks]
        documents = [chunk.text for chunk in all_chunks]
        metadatas = [{
            "knowledge_id": chunk.knowledge_id,
            "category": chunk.category,
            "title": chunk.metadata.get("title", ""),
            "tags": ",".join(chunk.metadata.get("tags", [])),
        } for chunk in all_chunks]

        await asyncio.to_thread(
            self._collection.add,
            ids=ids,
            embeddings=embeddings,
            documents=documents,
            metadatas=metadatas,
        )

        indexed_count = len(all_chunks)
        logger.info("Indexed %d chunks from knowledge items", indexed_count)
        return indexed_count

    async def search(
        self,
        query: str,
        top_k: int = 5,
        category: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Search for similar knowledge chunks."""
        query_embedding = await self._embedding_service.embed([query])

        where_filter = None
        if category:
            where_filter = {"category": category}

        results = await asyncio.to_thread(
            self._collection.query,
            query_embeddings=query_embedding,
            n_results=top_k,
            where=where_filter,
            include=["documents", "metadatas", "distances"],
        )

        items = []
        if results["ids"] and results["ids"][0]:
            for i, doc_id in enumerate(results["ids"][0]):
                metadata = results["metadatas"][0][i] if results["metadatas"] else {}
                distance = results["distances"][0][i] if results["distances"] else 0
                similarity_score = max(0.05, min(0.98, 1 - distance))

                items.append({
                    "text": results["documents"][0][i] if results["documents"] else "",
                    "score": similarity_score,
                    "source": metadata.get("knowledge_id", ""),
                    "category": metadata.get("category", ""),
                    "title": metadata.get("title", ""),
                })

        return items

    def delete(self, knowledge_id: str) -> None:
        """Delete all chunks for a knowledge item."""
        chunks = self._collection.get(where={"knowledge_id": knowledge_id})
        if chunks["ids"]:
            self._collection.delete(ids=chunks["ids"])
            logger.info("Deleted %d chunks for knowledge_id=%s", len(chunks["ids"]), knowledge_id)

    def count(self) -> int:
        """Return total number of chunks in collection."""
        return self._collection.count()


vector_store: Optional[KnowledgeVectorStore] = None


async def init_vector_store(embedding_service: EmbeddingService) -> Optional[KnowledgeVectorStore]:
    """Initialize vector store."""
    try:
        store = KnowledgeVectorStore(embedding_service)
        return store
    except Exception as e:
        logger.error("Failed to initialize vector store: %s", str(e))
        return None
