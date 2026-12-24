from app.core.config import settings
from app.services import moderation_service


def test_chat_requires_authentication(client):
    res = client.post("/api/matches/demo/chat", json={"text": "Hello fans!"})
    assert res.status_code == 401


def test_chat_persists_clean_message_and_blocks_abusive_message(client, fan_auth):
    ok_res = client.post(
        "/api/matches/demo/chat",
        json={"text": "What a great shot!"},
        headers=fan_auth["headers"],
    )
    assert ok_res.status_code == 201
    assert ok_res.json()["text"] == "What a great shot!"

    history = client.get("/api/matches/demo/chat").json()["messages"]
    assert len(history) == 1
    assert history[0]["text"] == "What a great shot!"

    # Abusive message MUST be blocked with HTTP 422 even without Gemini
    bad_res = client.post(
        "/api/matches/demo/chat",
        json={"text": "You are a fucking idiot"},
        headers=fan_auth["headers"],
    )
    assert bad_res.status_code == 422

    # Obfuscated profanity must also be blocked
    obf_res = client.post(
        "/api/matches/demo/chat",
        json={"text": "f*ck this umpire"},
        headers=fan_auth["headers"],
    )
    assert obf_res.status_code == 422

    # Blocked messages must NOT appear in persisted history
    history_after = client.get("/api/matches/demo/chat").json()["messages"]
    assert len(history_after) == 1


def test_chat_moderation_falls_back_safely_when_gemini_fails(client, fan_auth, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key-for-test")

    def _boom(_text):
        raise RuntimeError("Gemini outage")

    monkeypatch.setattr(moderation_service, "_call_gemini_moderation", _boom)

    # Clean message passes via fallback
    clean = client.post(
        "/api/matches/demo/chat",
        json={"text": "Come on India, great bowling!"},
        headers=fan_auth["headers"],
    )
    assert clean.status_code == 201

    # Abusive message is still blocked even though Gemini raised an error
    abusive = client.post(
        "/api/matches/demo/chat",
        json={"text": "shut up you moron"},
        headers=fan_auth["headers"],
    )
    assert abusive.status_code == 422


def test_chat_rate_limit_max_5_per_10_seconds(client, fan_auth):
    for i in range(5):
        res = client.post(
            "/api/matches/demo/chat",
            json={"text": f"Nice shot number {i + 1}!"},
            headers=fan_auth["headers"],
        )
        assert res.status_code == 201

    sixth = client.post(
        "/api/matches/demo/chat",
        json={"text": "Sixth message too quickly"},
        headers=fan_auth["headers"],
    )
    assert sixth.status_code == 429
    assert "Retry-After" in sixth.headers


def test_chat_timestamps_are_explicit_utc_and_persist_after_reload(client, db, fan_auth):
    from datetime import datetime

    from app.models.chat import ChatMessage
    from app.services.chat_service import serialize_chat_message

    post_res = client.post(
        "/api/matches/demo/chat",
        json={"text": "Timezone check message"},
        headers=fan_auth["headers"],
    )
    assert post_res.status_code == 201
    created_at = post_res.json()["created_at"]
    assert created_at.endswith("Z"), f"Expected UTC 'Z' suffix, got {created_at}"

    # Simulate SQLite returning a naive UTC datetime
    naive_row = ChatMessage(
        match_id="demo",
        user_id=fan_auth["user"]["id"],
        user_name=fan_auth["user"]["name"],
        text="Naive SQLite timestamp test",
        moderation_status="approved",
        created_at=datetime(2026, 12, 24, 5, 58, 38),
    )
    db.add(naive_row)
    db.commit()
    db.refresh(naive_row)

    serialized = serialize_chat_message(naive_row)
    assert serialized["created_at"] == "2026-12-24T05:58:38Z"

    history_res = client.get("/api/matches/demo/chat")
    assert history_res.status_code == 200
    messages = history_res.json()["messages"]
    assert len(messages) == 2
    assert all(m["created_at"].endswith("Z") for m in messages)
    naive_api = next(m for m in messages if m["text"] == "Naive SQLite timestamp test")
    assert naive_api["created_at"] == "2026-12-24T05:58:38Z"
