import asyncio
import json
import logging
from typing import Any, Dict

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ball import Ball
from app.services.match_service import get_match_or_404
from app.services.scoring_service import get_match_analytics

logger = logging.getLogger(__name__)


def build_fallback_commentary(ball_data: Dict[str, Any]) -> str:
    """Deterministic one-line commentary using strictly the supplied delivery data."""
    bowler = ball_data.get("bowler", "Bowler")
    batsman = ball_data.get("batsman", "Batter")
    over_label = ball_data.get("over_label", "")
    extra_type = ball_data.get("extra_type")
    runs_off_bat = int(ball_data.get("runs_off_bat", 0))
    total_runs = int(ball_data.get("total_runs", 0))
    is_wicket = bool(ball_data.get("is_wicket", False))
    wicket_type = ball_data.get("wicket_type") or "out"
    dismissed = ball_data.get("dismissed_player") or batsman

    prefix = f"{over_label} " if over_label else ""
    if is_wicket:
        return f"{prefix}{bowler} to {batsman}, OUT! {dismissed} is dismissed ({wicket_type})."
    if extra_type == "wide":
        return f"{prefix}{bowler} to {batsman}, wide ball, {total_runs} extra run(s) added."
    if extra_type == "noball":
        return f"{prefix}{bowler} to {batsman}, no-ball! {total_runs} total run(s) off the delivery."
    if extra_type == "bye":
        return f"{prefix}{bowler} to {batsman}, {total_runs} bye(s) taken."
    if extra_type == "legbye":
        return f"{prefix}{bowler} to {batsman}, {total_runs} leg-bye(s) taken."
    if runs_off_bat == 6:
        return f"{prefix}{bowler} to {batsman}, SIX! Launched over the ropes for 6 runs."
    if runs_off_bat == 4:
        return f"{prefix}{bowler} to {batsman}, FOUR! Crisp boundary through the gap."
    if runs_off_bat == 0:
        return f"{prefix}{bowler} to {batsman}, dot ball, no run."
    if runs_off_bat == 1:
        return f"{prefix}{bowler} to {batsman}, 1 run taken to rotate the strike."
    return f"{prefix}{bowler} to {batsman}, {runs_off_bat} runs added."


def _call_gemini_commentary(ball_data: Dict[str, Any]) -> str:
    from google import genai
    from google.genai import types

    prompt = (
        "Generate exactly ONE short, lively cricket broadcast commentary sentence for this delivery. "
        "Use ONLY the facts in the JSON below. "
        "Do NOT invent any player statistics, averages, career records, venue details, or events not in the JSON.\n\n"
        f"Delivery JSON:\n{json.dumps(ball_data)}"
    )
    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(temperature=0.6, max_output_tokens=80),
    )
    text = (response.text or "").strip().replace("\n", " ")
    return text or build_fallback_commentary(ball_data)


async def generate_ball_commentary(ball_data: Dict[str, Any]) -> str:
    """Generate one-line AI commentary without blocking live updates; falls back safely on error."""
    if not settings.GEMINI_API_KEY.strip():
        return build_fallback_commentary(ball_data)

    try:
        commentary = await asyncio.wait_for(
            asyncio.to_thread(_call_gemini_commentary, ball_data),
            timeout=settings.GEMINI_TIMEOUT_SECONDS,
        )
        return commentary[:300]
    except Exception as exc:
        logger.warning("Gemini commentary generation failed; using factual fallback: %s", exc)
        return build_fallback_commentary(ball_data)


def persist_ball_commentary(db: Session, match_id: str, seq: int, commentary: str) -> None:
    """Save generated commentary onto the stored Ball record."""
    ball = db.query(Ball).filter(Ball.match_id == match_id, Ball.seq == seq).first()
    if ball is not None:
        ball.commentary = commentary
        db.commit()


def _build_grounded_fallback_answer(question: str, analytics: Dict[str, Any]) -> str:
    q = question.lower().strip()
    total_balls = analytics.get("total_balls_recorded", 0)
    innings = analytics.get("innings", [])
    current_inn_num = analytics.get("current_innings", 1)
    current_inn = next(
        (i for i in innings if i["innings_number"] == current_inn_num),
        innings[-1] if innings else None,
    )

    cricket_keywords = {
        "score", "runs", "run", "wicket", "wickets", "scorer", "top", "batter", "batsman",
        "bowler", "bowling", "batting", "over", "overs", "rate", "extras", "wide", "wides",
        "noball", "no-ball", "bye", "byes", "legbye", "six", "sixes", "four", "fours",
        "boundary", "boundaries", "ball", "balls", "match", "team", "india", "australia",
        "innings", "target", "status", "last", "recent", "leading", "highest", "summary",
        "who", "what", "how many", "economy", "strike",
    }
    if not any(kw in q for kw in cricket_keywords):
        return (
            "I can only answer questions about this match based on recorded match statistics. "
            "That information is unavailable in the match data."
        )

    if total_balls == 0:
        return (
            f"No deliveries have been recorded yet for {analytics['title']}, "
            "so match statistics are currently unavailable."
        )

    if "top scorer" in q or "highest scorer" in q or "most runs" in q or "leading scorer" in q or ("who" in q and ("lead" in q or "best bat" in q or "top bat" in q)):
        top = analytics.get("top_scorer")
        if not top:
            return "Batting data is currently unavailable."
        return (
            f"The top scorer so far is {top['name']} with {top['runs']} runs off "
            f"{top['balls']} balls ({top['fours']} fours, {top['sixes']} sixes, "
            f"strike rate {top['strike_rate']})."
        )

    if "top bowler" in q or "most wickets" in q or "highest wicket" in q or "best bowler" in q or "wicket taker" in q:
        top_b = analytics.get("top_bowler")
        if not top_b:
            return "Bowling data is currently unavailable."
        return (
            f"The leading wicket-taker is {top_b['name']} with {top_b['wickets']} wicket(s) "
            f"for {top_b['runs_conceded']} runs in {top_b['overs']} overs "
            f"(economy {top_b['economy']})."
        )

    if "extra" in q or "wide" in q or "no-ball" in q or "noball" in q or "bye" in q:
        ex = analytics["extras"]
        return (
            f"Total extras recorded: {ex['total']} "
            f"(wides: {ex['wides']}, no-balls: {ex['no_balls']}, "
            f"byes: {ex['byes']}, leg-byes: {ex['leg_byes']})."
        )

    if "six" in q or "four" in q or "boundar" in q:
        return (
            f"So far in {analytics['title']}, there have been "
            f"{analytics['total_fours']} four(s) and {analytics['total_sixes']} six(es)."
        )

    if "run rate" in q and current_inn:
        return (
            f"In innings {current_inn['innings_number']} ({current_inn['batting_team']}), "
            f"the current run rate is {current_inn['run_rate']} runs per over "
            f"({current_inn['total_runs']}/{current_inn['wickets']} in {current_inn['overs']} overs)."
        )

    if "wicket" in q and current_inn:
        return (
            f"{current_inn['batting_team']} have lost {current_inn['wickets']} wicket(s) "
            f"in innings {current_inn['innings_number']} "
            f"({analytics['total_match_wickets']} total wickets across the match)."
        )

    if "last" in q or "recent" in q:
        recent = analytics.get("recent_balls", [])
        if not recent:
            return "No recent deliveries are available yet."
        summary = ", ".join(
            f"{b['over_label']} ({b['event_type']}: {b['total_runs']}r)" for b in recent
        )
        return f"Recent deliveries: {summary}."

    if any(term in q for term in ("score", "total runs", "runs", "over", "overs", "summary", "status")):
        if current_inn:
            return (
                f"{analytics['title']} — Innings {current_inn['innings_number']}: "
                f"{current_inn['batting_team']} are {current_inn['total_runs']}/{current_inn['wickets']} "
                f"in {current_inn['overs']} overs (run rate {current_inn['run_rate']}). "
                f"Total runs across the match: {analytics['total_match_runs']}."
            )

    return (
        "That specific detail is unavailable in the recorded match data. "
        f"Current recorded score: {current_inn['batting_team']} {current_inn['total_runs']}/{current_inn['wickets']} "
        f"in {current_inn['overs']} overs."
        if current_inn
        else "That specific information is unavailable in the recorded match data."
    )


def _call_gemini_ask(question: str, analytics: Dict[str, Any]) -> str:
    from google import genai
    from google.genai import types

    system_instruction = (
        "You are Krikbuzz Live's match statistics assistant. "
        "Answer the user's question strictly using ONLY the JSON match data provided. "
        "Do NOT invent, estimate, or recall any statistics not explicitly present in the JSON. "
        "If the requested information is missing or unavailable in the JSON, clearly state that the data is unavailable. "
        "If the question is unrelated to this match, politely decline and state that you only answer questions from recorded match data. "
        "Keep answers concise, clear, and factual."
    )
    prompt = f"Match Data JSON:\n{json.dumps(analytics)}\n\nQuestion: {question}"
    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=0.2,
            max_output_tokens=220,
        ),
    )
    text = (response.text or "").strip()
    return text or _build_grounded_fallback_answer(question, analytics)


async def ask_the_match(db: Session, match_id: str, question: str) -> str:
    """Answer a question about a match grounded strictly on SQLite statistics."""
    match = get_match_or_404(db, match_id)
    analytics = get_match_analytics(db, match)

    if not settings.GEMINI_API_KEY.strip():
        return _build_grounded_fallback_answer(question, analytics)

    try:
        return await asyncio.wait_for(
            asyncio.to_thread(_call_gemini_ask, question, analytics),
            timeout=settings.GEMINI_TIMEOUT_SECONDS,
        )
    except Exception as exc:
        logger.warning("Gemini Ask-the-Match failed; using grounded fallback: %s", exc)
        return _build_grounded_fallback_answer(question, analytics)
