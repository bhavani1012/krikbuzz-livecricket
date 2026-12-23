import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.ball import Ball
from app.models.innings import Innings
from app.models.match import Match
from app.services.match_service import serialize_ball
from app.services.prediction_service import score_over_predictions
from app.services.scoring_service import apply_ball_to_innings, get_match_scoreboard
from app.simulator.ball_generator import (
    GeneratedDelivery,
    generate_delivery,
    get_team_batters,
    get_team_bowlers,
)


@dataclass
class SimulationStepResult:
    ball: Dict
    scoreboard: Dict
    innings_number: int
    completed_over: Optional[int]
    scored_predictions: List[Dict]


def _reconstruct_batting_state(innings: Innings, existing_balls: List[Ball]) -> Tuple[str, str, int]:
    """Reconstruct current striker, non-striker, and next batter index from persisted balls."""
    batters = get_team_batters(innings.batting_team)
    striker = batters[0]
    non_striker = batters[1]
    next_idx = 2

    prev_legal_balls = 0
    for b in existing_balls:
        if b.is_wicket:
            dismissed = b.dismissed_player or b.batsman
            replacement = batters[next_idx] if next_idx < len(batters) else f"{innings.batting_team} Batter {next_idx + 1}"
            if next_idx < len(batters):
                next_idx += 1
            if dismissed == non_striker:
                non_striker = replacement
            else:
                striker = replacement
        else:
            # Odd total runs on legal ball or odd runs off bat rotate strike
            runs_for_rotation = b.runs_off_bat if b.extra_type in {"wide", "noball"} else b.total_runs
            if runs_for_rotation % 2 == 1:
                striker, non_striker = non_striker, striker

        if b.is_legal:
            prev_legal_balls += 1
            if prev_legal_balls % 6 == 0:
                striker, non_striker = non_striker, striker

    return striker, non_striker, next_idx


def _pick_bowler(innings: Innings, over_index_zero_based: int) -> str:
    bowlers = get_team_bowlers(innings.bowling_team)
    return bowlers[over_index_zero_based % len(bowlers)]


def _get_or_create_active_innings(db: Session, match: Match) -> Innings:
    innings = db.scalar(
        select(Innings).where(
            Innings.match_id == match.id,
            Innings.innings_number == match.current_innings,
        )
    )
    if innings is not None:
        return innings

    batting_team = match.team_a if match.current_innings % 2 == 1 else match.team_b
    bowling_team = match.team_b if match.current_innings % 2 == 1 else match.team_a
    innings = Innings(
        match_id=match.id,
        innings_number=match.current_innings,
        batting_team=batting_team,
        bowling_team=bowling_team,
        status="live",
    )
    db.add(innings)
    db.flush()
    return innings


def _advance_innings_if_needed(db: Session, match: Match, innings: Innings) -> None:
    """
    Transition to the next innings if 10 wickets fall, overs_limit is reached,
    or target is chased. For the demo match, keep looping into fresh innings
    so live simulation runs indefinitely with strictly increasing ball sequences.
    """
    innings_complete = (
        innings.wickets >= 10
        or innings.legal_balls >= match.overs_limit * 6
        or (innings.target is not None and innings.total_runs >= innings.target)
    )
    if not innings_complete:
        return

    innings.status = "completed"
    if not match.is_demo and match.current_innings >= 2:
        match.status = "completed"
        db.flush()
        return

    next_innings_number = match.current_innings + 1
    next_batting = innings.bowling_team
    next_bowling = innings.batting_team
    # In a 2-innings cycle, odd innings start fresh without a chase target.
    next_target = (innings.total_runs + 1) if next_innings_number % 2 == 0 else None

    match.current_innings = next_innings_number
    match.status = "live"
    next_innings = Innings(
        match_id=match.id,
        innings_number=next_innings_number,
        batting_team=next_batting,
        bowling_team=next_bowling,
        target=next_target,
        status="live",
    )
    db.add(next_innings)
    db.flush()


def step_match(
    db: Session,
    match_id: str,
    delivery_override: Optional[GeneratedDelivery] = None,
    rng: Optional[random.Random] = None,
) -> SimulationStepResult:
    """
    Generate, persist, score, and commit a single delivery for a match atomically.
    Must be committed before broadcasting over WebSocket.
    """
    match = db.get(Match, match_id)
    if match is None:
        raise ValueError(f"Match '{match_id}' does not exist.")

    innings = _get_or_create_active_innings(db, match)
    if innings.status == "completed":
        _advance_innings_if_needed(db, match, innings)
        innings = _get_or_create_active_innings(db, match)

    existing_innings_balls = list(
        db.scalars(
            select(Ball)
            .where(Ball.innings_id == innings.id)
            .order_by(Ball.seq.asc())
        ).all()
    )
    striker, non_striker, _ = _reconstruct_batting_state(innings, existing_innings_balls)

    max_seq = (
        db.scalar(select(func.coalesce(func.max(Ball.seq), 0)).where(Ball.match_id == match.id))
        or 0
    )
    next_seq = int(max_seq) + 1

    prev_legal = innings.legal_balls
    over_index = prev_legal // 6
    bowler = _pick_bowler(innings, over_index)
    delivery = delivery_override or generate_delivery(rng=rng)

    # Calculate cricket over numbering accurately:
    # Only legal balls increment legal_balls and advance overs.
    over_number = over_index + 1  # 1-indexed over for predictions
    ball_in_over = (prev_legal % 6) + 1  # 1..6
    over_label = f"{over_index}.{ball_in_over}"

    dismissed_player = striker if delivery.is_wicket else None
    ball = Ball(
        match_id=match.id,
        innings_id=innings.id,
        innings_number=innings.innings_number,
        seq=next_seq,
        over_number=over_number,
        ball_in_over=ball_in_over,
        over_label=over_label,
        batsman=striker,
        non_striker=non_striker,
        bowler=bowler,
        runs_off_bat=delivery.runs_off_bat,
        extra_runs=delivery.extra_runs,
        extra_type=delivery.extra_type,
        total_runs=delivery.total_runs,
        is_legal=delivery.is_legal,
        is_wicket=delivery.is_wicket,
        wicket_type=delivery.wicket_type,
        dismissed_player=dismissed_player,
        event_type=delivery.event_type,
        commentary=None,
    )
    db.add(ball)
    apply_ball_to_innings(innings, ball)
    db.flush()

    completed_over: Optional[int] = None
    scored_predictions: List[Dict] = []
    if delivery.is_legal and innings.legal_balls % 6 == 0:
        completed_over = over_number
        scored_predictions = score_over_predictions(
            db, match.id, innings.innings_number, completed_over
        )
    elif innings.wickets >= 10:
        # Innings ended mid-over; score predictions for the finished over
        completed_over = over_number
        scored_predictions = score_over_predictions(
            db, match.id, innings.innings_number, completed_over
        )

    _advance_innings_if_needed(db, match, innings)
    db.commit()
    db.refresh(ball)

    ball_data = serialize_ball(ball)
    scoreboard = get_match_scoreboard(db, match)
    return SimulationStepResult(
        ball=ball_data,
        scoreboard=scoreboard,
        innings_number=ball.innings_number,
        completed_over=completed_over,
        scored_predictions=scored_predictions,
    )
