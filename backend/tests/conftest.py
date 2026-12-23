import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import database
from app.core.config import settings
from app.database import Base, get_db
from app.main import app
from app.services.auth_service import seed_admin_account
from app.services.chat_service import chat_rate_limiter
from app.services.match_service import ensure_demo_match
from app.simulator.simulator_worker import simulator_worker


@pytest.fixture()
def test_db_session(tmp_path, monkeypatch):
    """Create an isolated temporary SQLite database for each test."""
    db_file = tmp_path / "test_krikbuzz.db"
    test_url = f"sqlite:///{db_file.as_posix()}"

    test_engine = create_engine(
        test_url,
        connect_args={"check_same_thread": False, "timeout": 30},
        future=True,
    )

    @event.listens_for(test_engine, "connect")
    def _pragmas(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
        bind=test_engine,
        class_=database.Session,
    )

    Base.metadata.create_all(bind=test_engine)

    # Disable automatic background simulator loop and external Gemini calls during unit tests
    monkeypatch.setattr(settings, "AUTO_START_SIMULATOR", False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(database, "engine", test_engine)
    monkeypatch.setattr(database, "SessionLocal", TestingSessionLocal)

    chat_rate_limiter.reset()

    db = TestingSessionLocal()
    ensure_demo_match(db)
    db.close()

    def _override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _override_get_db
    try:
        yield TestingSessionLocal
    finally:
        app.dependency_overrides.clear()
        chat_rate_limiter.reset()
        test_engine.dispose()


@pytest.fixture()
def client(test_db_session):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def db(test_db_session):
    session = test_db_session()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def fan_auth(client):
    res = client.post(
        "/api/auth/signup",
        json={"name": "Test Fan", "email": "fan@example.com", "password": "Test@123"},
    )
    assert res.status_code == 201
    data = res.json()
    return {
        "token": data["token"],
        "user": data["user"],
        "headers": {"Authorization": f"Bearer {data['token']}"},
    }


@pytest.fixture()
def admin_auth(client, test_db_session):
    session = test_db_session()
    seed_admin_account(
        session,
        name="Match Admin",
        email="admin@example.com",
        password="Admin@1234",
    )
    session.close()

    res = client.post(
        "/api/auth/login",
        json={"email": "admin@example.com", "password": "Admin@1234"},
    )
    assert res.status_code == 200
    data = res.json()
    return {
        "token": data["token"],
        "user": data["user"],
        "headers": {"Authorization": f"Bearer {data['token']}"},
    }


@pytest.fixture(autouse=True)
def _cleanup_simulator():
    yield
    # Ensure no stray simulator tasks survive across tests
    if simulator_worker.is_running("demo"):
        import asyncio

        asyncio.run(simulator_worker.stop("demo"))
