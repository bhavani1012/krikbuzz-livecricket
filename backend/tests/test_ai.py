import asyncio

from app.core.config import settings
from app.models.ball import Ball
from app.services import ai_service
from app.services.ai_service import generate_ball_commentary, persist_ball_commentary
from app.simulator.ball_generator import GeneratedDelivery
from app.simulator.match_simulator import step_match


def test_ask_the_match_grounded_on_sqlite_stats(client, db):
    # No balls yet -> reports data unavailable
    empty_res = client.post(
        "/api/matches/demo/ask",
        json={"question": "Who is the top scorer?"},
    )
    assert empty_res.status_code == 200
    assert "unavailable" in empty_res.json()["answer"].lower()

    # Record deterministic deliveries
    step_match(db, "demo", delivery_override=GeneratedDelivery("four", 4, 0, None, 4, True, False, None))
    step_match(db, "demo", delivery_override=GeneratedDelivery("six", 6, 0, None, 6, True, False, None))
    step_match(db, "demo", delivery_override=GeneratedDelivery("wide", 0, 1, "wide", 1, False, False, None))
    step_match(db, "demo", delivery_override=GeneratedDelivery("wicket", 0, 0, None, 0, True, True, "bowled"))

    # Top scorer is Rohit Sharma with 10 runs (4 + 6)
    top_res = client.post("/api/matches/demo/ask", json={"question": "Who is the top scorer?"})
    assert top_res.status_code == 200
    answer = top_res.json()["answer"]
    assert "Rohit Sharma" in answer
    assert "10" in answer

    # Total runs = 11
    runs_res = client.post("/api/matches/demo/ask", json={"question": "What are the total runs?"})
    assert runs_res.status_code == 200
    assert "11" in runs_res.json()["answer"]

    # Wickets = 1
    wkt_res = client.post("/api/matches/demo/ask", json={"question": "How many wickets have fallen?"})
    assert wkt_res.status_code == 200
    assert "1" in wkt_res.json()["answer"]

    # Extras = 1 wide
    extras_res = client.post("/api/matches/demo/ask", json={"question": "How many extras?"})
    assert extras_res.status_code == 200
    assert "1" in extras_res.json()["answer"]

    # Unrelated question must NOT fabricate match facts
    unrelated_res = client.post(
        "/api/matches/demo/ask",
        json={"question": "What is the capital of France?"},
    )
    assert unrelated_res.status_code == 200
    assert "unavailable" in unrelated_res.json()["answer"].lower()


def test_commentary_generation_persistence_and_gemini_failure_resilience(db, monkeypatch):
    step = step_match(
        db,
        "demo",
        delivery_override=GeneratedDelivery("six", 6, 0, None, 6, True, False, None),
    )

    # Simulate Gemini API failure -> fallback commentary still returned cleanly
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key")

    def _fail(_ball_data):
        raise RuntimeError("API quota exceeded")

    monkeypatch.setattr(ai_service, "_call_gemini_commentary", _fail)
    commentary = asyncio.run(generate_ball_commentary(step.ball))
    assert "SIX" in commentary or "6" in commentary
    assert step.ball["batsman"] in commentary

    persist_ball_commentary(db, "demo", step.ball["seq"], commentary)
    saved_ball = db.query(Ball).filter(Ball.match_id == "demo", Ball.seq == step.ball["seq"]).first()
    assert saved_ball is not None
    assert saved_ball.commentary == commentary


def test_ask_the_match_uses_gemini_when_available(client, db, monkeypatch):
    step_match(db, "demo", delivery_override=GeneratedDelivery("four", 4, 0, None, 4, True, False, None))
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key")

    def _mock_gemini(question, analytics):
        top = analytics["top_scorer"]
        return f"Grounded Gemini Answer: {top['name']} leads with {top['runs']} runs."

    monkeypatch.setattr(ai_service, "_call_gemini_ask", _mock_gemini)
    res = client.post("/api/matches/demo/ask", json={"question": "Who is the top scorer?"})
    assert res.status_code == 200
    assert res.json()["answer"] == "Grounded Gemini Answer: Rohit Sharma leads with 4 runs."
