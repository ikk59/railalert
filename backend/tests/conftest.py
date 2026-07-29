"""
pytest fixtures for backend tests.

Strategy:
- tmp_db_path sets DB_PATH env var FIRST (via tmp_path fixture)
- clean_app_state then reloads db + main with the fresh env var
- db_module and client both end up using the same db instance
- MQTTSubscriber is patched to skip real network I/O
- Global state (sse_broker, metrics) is reset per test
"""
import os
import sys
import importlib
import pytest


_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)


class FakeMQTTSubscriber:
    """Stand-in for MQTTSubscriber to avoid real broker connection."""
    def __init__(self, on_message_callback=None):
        self.on_message_callback = on_message_callback

    def start(self):
        pass

    def stop(self):
        pass


@pytest.fixture
def tmp_db_path(tmp_path, monkeypatch):
    """Set DB_PATH env var to a per-test tmp file. Must be applied before any
    module that imports db (e.g. main) is loaded."""
    db_file = tmp_path / "test_data.db"
    monkeypatch.setenv("DB_PATH", str(db_file))
    return db_file


@pytest.fixture
def main_module(tmp_db_path, monkeypatch):
    """Reload db + storage + main with a fresh DB_PATH; reset global mutable state.

    storage.repository must be reloaded together with db — otherwise it keeps a
    stale import reference to the pre-reload db module (writes would go to the
    default data.db instead of the per-test tmp file).
    """
    for mod in (
        "db", "storage", "storage.repository", "storage.inspection_repository",
        "storage.knowledge_repository", "storage.decision_repository",
        "ingestion", "ingestion.sse_handler",
        "domain", "domain.metrics", "domain.llm_utils",
        "domain.agent", "domain.chat_engine", "domain.tool_executor",
        "domain.orchestrator",
        "domain.inspection_scheduling",
        "domain.demo_dispatch",
        "domain.dispatch_mapper",
        "domain.knowledge", "domain.knowledge.chunker",
        "domain.knowledge.embedding", "domain.knowledge.vector_store",
        "domain.tts_service", "domain.voice_agent",
        "openai_client", "rate_limit",
        "routers", "routers.events", "routers.inspections", "routers.analytics",
        "routers.knowledge", "routers.alerts", "routers.chat", "routers.voice",
        "routers.dispatch",
        "main",
    ):
        if mod in sys.modules:
            del sys.modules[mod]
    monkeypatch.setenv("DEMO_MODE", "false")
    monkeypatch.setattr("mqtt_client.MQTTSubscriber", FakeMQTTSubscriber)
    import main
    main.sse_broker._subscribers.clear()
    main.sse_broker._loop = None
    main.metrics.reset()
    return main


@pytest.fixture
def db_module(main_module):
    """Return the db module (same instance main is using)."""
    import db
    return db


@pytest.fixture
def client(main_module):
    """FastAPI TestClient with MQTTSubscriber patched (no real broker).
    raise_server_exceptions=False lets the global exception handler convert
    unhandled exceptions into 500 JSON responses (as in production)."""
    from fastapi.testclient import TestClient
    with TestClient(main_module.app, raise_server_exceptions=False) as c:
        yield c
