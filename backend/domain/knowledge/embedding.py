"""Embedding provider with dual backend: Ollama (local) and DashScope (cloud)."""
import logging
import os
from typing import List, Optional

import httpx

logger = logging.getLogger(__name__)

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_EMBEDDING_MODEL", "qwen3-embedding:latest")
DASHSCOPE_EMBEDDING_MODEL = os.getenv("DASHSCOPE_EMBEDDING_MODEL", "text-embedding-v3")


class EmbeddingProvider:
    """Base embedding provider interface."""

    async def embed(self, texts: List[str]) -> List[List[float]]:
        raise NotImplementedError

    async def is_available(self) -> bool:
        raise NotImplementedError


class OllamaProvider(EmbeddingProvider):
    """Ollama local embedding provider."""

    def __init__(self, url: str = OLLAMA_URL, model: str = OLLAMA_MODEL):
        self._url = url
        self._model = model

    async def embed(self, texts: List[str]) -> List[List[float]]:
        async with httpx.AsyncClient(timeout=60.0) as client:
            # New Ollama API: POST /api/embed with batch input
            try:
                response = await client.post(
                    f"{self._url}/api/embed",
                    json={"model": self._model, "input": texts}
                )
                response.raise_for_status()
                data = response.json()
                return data["embeddings"]
            except Exception as e:
                logger.error("Ollama embed API failed: %s, trying legacy API", str(e))

            # Fallback: legacy /api/embeddings (one-by-one)
            embeddings = []
            for text in texts:
                try:
                    response = await client.post(
                        f"{self._url}/api/embeddings",
                        json={"model": self._model, "prompt": text}
                    )
                    response.raise_for_status()
                    data = response.json()
                    embeddings.append(data["embedding"])
                except Exception as e2:
                    logger.error("Ollama legacy embedding failed: %s", str(e2))
                    raise
            return embeddings

    async def is_available(self) -> bool:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                response = await client.get(f"{self._url}/api/tags")
                return response.status_code == 200
        except Exception:
            return False


class DashScopeProvider(EmbeddingProvider):
    """DashScope cloud embedding provider (OpenAI compatible)."""

    def __init__(self, client, model: str = DASHSCOPE_EMBEDDING_MODEL):
        self._client = client
        self._model = model

    async def embed(self, texts: List[str]) -> List[List[float]]:
        if not self._client:
            raise RuntimeError("DashScope client not initialized")

        embeddings = []
        batch_size = 25
        for i in range(0, len(texts), batch_size):
            batch = texts[i:i + batch_size]
            try:
                response = await self._client.embeddings.create(
                    model=self._model,
                    input=batch
                )
                batch_embeddings = [item.embedding for item in response.data]
                embeddings.extend(batch_embeddings)
            except Exception as e:
                logger.error("DashScope embedding failed: %s", str(e))
                raise
        return embeddings

    async def is_available(self) -> bool:
        return self._client is not None


class EmbeddingService:
    """Embedding service with fallback logic."""

    def __init__(self, primary: EmbeddingProvider, fallback: Optional[EmbeddingProvider] = None):
        self._primary = primary
        self._fallback = fallback
        self._active_provider: Optional[EmbeddingProvider] = None

    async def initialize(self) -> bool:
        """Detect available provider and set active."""
        if await self._primary.is_available():
            self._active_provider = self._primary
            logger.info("Embedding provider: %s", type(self._primary).__name__)
            return True
        elif self._fallback and await self._fallback.is_available():
            self._active_provider = self._fallback
            logger.info("Embedding provider (fallback): %s", type(self._fallback).__name__)
            return True
        else:
            logger.warning("No embedding provider available, vector search disabled")
            return False

    async def embed(self, texts: List[str]) -> List[List[float]]:
        if not self._active_provider:
            raise RuntimeError("No embedding provider available")
        return await self._active_provider.embed(texts)

    @property
    def available(self) -> bool:
        return self._active_provider is not None


embedding_service: Optional[EmbeddingService] = None


async def init_embedding_service(dashscope_client=None) -> Optional[EmbeddingService]:
    """Initialize embedding service with provider detection."""
    provider_name = os.getenv("EMBEDDING_PROVIDER", "ollama").lower()

    ollama = OllamaProvider()
    dashscope = DashScopeProvider(dashscope_client) if dashscope_client else None

    if provider_name == "dashscope":
        service = EmbeddingService(primary=dashscope, fallback=ollama)
    else:
        service = EmbeddingService(primary=ollama, fallback=dashscope)

    if await service.initialize():
        return service
    return None
