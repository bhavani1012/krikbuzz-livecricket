from typing import List

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ball import Ball
from app.models.innings import Innings
from app.models.match import Match
from app.schemas.match import InningsSummary, MatchSummary
from app.services.scoring_service import build_innings_summary, get_match_scoreboard


def ensure_demo_match(db: Session) -> Match:
    """Ensure the permanent 'demo' match (India vs Australia) exists without overwriting data."""
    match = db.get(Match, settings.DEMO_MATCH_ID)
    if match is None:
        match = Match(
            id=settings.DEMO_MATCH_ID,
            title="India vs Australia",
            team_a="India",
            team_b="Australia",
            format="T20",
            overs_limit=settings.DEMO_OVERS_LIMIT,
            status="live",
            current_innings=1,
            toss_winner="India",
            toss_decision="bat",
            venue="Melbourne Cricket Ground",
            is_demo=True,
        )
        db.add(match)
        db.flush()

        innings_1 = Innings(
            match_id=match.id,
            innings_number=1,
            batting_team="India",
            bowling_team="Australia",
            status="live",
        )
        db.add(innings_1)
        db.commit()
        db.refresh(match)
    else:
        existing_innings = db.scalar(
            select(func.count(Innings.id)).where(Innings.match_id == match.id)
        )
        if not existing_innings:
            db.add(
                Innings(
                    match_id=match.id,
                    innings_number=1,
                    batting_team=match.team_a,
                    bowling_team=match.team_b,
                    status="live",
                )
            )
            db.commit()
            db.refresh(match)
    return match


def get_match_or_404(db: Session, match_id: str) -> Match:
    match = db.get(Match, match_id)
    if match is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Match '{match_id}' not found.",
        )
    return match


def get_match_summary(db: Session, match: Match) -> MatchSummary:
    innings_rows = list(
        db.scalars(
            select(Innings)
            .where(Innings.match_id == match.id)
            .order_by(Innings.innings_number.asc())
        ).all()
    )
    scoreboard = get_match_scoreboard(db, match)
    return MatchSummary(
        id=match.id,
        title=match.title,
        team_a=match.team_a,
        team_b=match.team_b,
        format=match.format,
        overs_limit=match.overs_limit,
        status=match.status,
        current_innings=match.current_innings,
        toss_winner=match.toss_winner,
        toss_decision=match.toss_decision,
        venue=match.venue,
        is_demo=match.is_demo,
        last_seq=scoreboard["last_seq"],
        scoreboard=scoreboard,
        innings=[InningsSummary(**build_innings_summary(i)) for i in innings_rows],
    )


def list_matches(db: Session) -> List[MatchSummary]:
    matches = list(db.scalars(select(Match).order_by(Match.is_demo.desc(), Match.created_at.asc())).all())
    return [get_match_summary(db, m) for m in matches]


def get_balls_since(db: Session, match_id: str, since: int = 0) -> List[Ball]:
    get_match_or_404(db, match_id)
    safe_since = max(0, since)
    return list(
        db.scalars(
            select(Ball)
            .where(Ball.match_id == match_id, Ball.seq > safe_since)
            .order_by(Ball.seq.asc())
        ).all()
    )


def serialize_ball(ball: Ball) -> dict:
    return {
        "id": ball.id,
        "match_id": ball.match_id,
        "innings_id": ball.innings_id,
        "innings_number": ball.innings_number,
        "seq": ball.seq,
        "over_number": ball.over_number,
        "ball_in_over": ball.ball_in_over,
        "over_label": ball.over_label,
        "batsman": ball.batsman,
        "non_striker": ball.non_striker,
        "bowler": ball.bowler,
        "runs_off_bat": ball.runs_off_bat,
        "extra_runs": ball.extra_runs,
        "extra_type": ball.extra_type,
        "total_runs": ball.total_runs,
        "is_legal": ball.is_legal,
        "is_wicket": ball.is_wicket,
        "wicket_type": ball.wicket_type,
        "dismissed_player": ball.dismissed_player,
        "event_type": ball.event_type,
        "commentary": ball.commentary,
        "created_at": ball.created_at.isoformat() if ball.created_at else None,
    }
