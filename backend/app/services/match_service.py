from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ball import Ball
from app.models.innings import Innings
from app.models.match import Match
from app.schemas.ball import BallResponse
from app.schemas.match import (
    CompletedInningsDetail,
    CompletedMatchDetailResponse,
    CompletedMatchesListResponse,
    CompletedMatchSummary,
    InningsSummary,
    MatchSummary,
)
from app.services.scoring_service import (
    build_innings_summary,
    compute_batting_and_bowling_stats,
    get_match_scoreboard,
)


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


def _is_valid_completed_pair(inn1: Innings, inn2: Innings) -> bool:
    """Verify two innings form a genuinely completed match with flipped teams."""
    if inn1.status != "completed" or inn2.status != "completed":
        return False
    if not inn1.batting_team or not inn1.bowling_team:
        return False
    if inn1.batting_team == inn1.bowling_team:
        return False
    return (
        inn1.batting_team == inn2.bowling_team
        and inn1.bowling_team == inn2.batting_team
    )


def _calculate_match_result(inn1: Innings, inn2: Innings) -> Tuple[str, Optional[str]]:
    """Compute match result strictly from stored innings totals."""
    if inn1.status != "completed" or inn2.status != "completed":
        return "Incomplete", None
    if inn2.total_runs > inn1.total_runs:
        wickets_left = max(0, 10 - inn2.wickets)
        unit = "wicket" if wickets_left == 1 else "wickets"
        return f"{inn2.batting_team} won by {wickets_left} {unit}", inn2.batting_team
    if inn1.total_runs > inn2.total_runs:
        margin = inn1.total_runs - inn2.total_runs
        unit = "run" if margin == 1 else "runs"
        return f"{inn1.batting_team} won by {margin} {unit}", inn1.batting_team
    return "Match tied", None


def _build_innings_consistency_warning(
    inn: Innings,
    calc_runs: int,
    calc_wkts: int,
    calc_legal: int,
    calc_extras: int,
) -> Optional[str]:
    """Compare stored innings aggregates against recomputed ball sums without altering data."""
    if (
        inn.total_runs == calc_runs
        and inn.wickets == calc_wkts
        and inn.legal_balls == calc_legal
        and inn.extras == calc_extras
    ):
        return None
    return (
        f"Innings {inn.innings_number} stored totals "
        f"({inn.total_runs}/{inn.wickets}, {inn.legal_balls} legal balls, {inn.extras} extras) "
        f"differ from recorded ball sums "
        f"({calc_runs}/{calc_wkts}, {calc_legal} legal balls, {calc_extras} extras). "
        "Match result uses stored innings totals."
    )


def _get_innings_ball_aggregates(db: Session, innings_ids: List[int]) -> dict[int, tuple[int, int, int, int]]:
    """Aggregate runs, wickets, legal balls, and extras per innings_id in one query."""
    if not innings_ids:
        return {}
    rows = db.execute(
        select(
            Ball.innings_id,
            func.coalesce(func.sum(Ball.total_runs), 0),
            func.coalesce(func.sum(case((Ball.is_wicket.is_(True), 1), else_=0)), 0),
            func.coalesce(func.sum(case((Ball.is_legal.is_(True), 1), else_=0)), 0),
            func.coalesce(func.sum(Ball.extra_runs), 0),
        )
        .where(Ball.innings_id.in_(innings_ids))
        .group_by(Ball.innings_id)
    ).all()
    return {
        int(row[0]): (int(row[1]), int(row[2]), int(row[3]), int(row[4]))
        for row in rows
    }


def _collect_completed_entries(db: Session) -> List[Tuple[str, Match, Optional[int], Innings, Innings]]:
    """
    Collect genuinely completed match entries without modifying any DB records.
    - For looping demo matches: pair consecutive (odd, even) completed innings with flipped teams.
    - For non-demo matches: require status == 'completed' AND exactly two valid completed innings.
    """
    matches = list(
        db.scalars(select(Match).order_by(Match.is_demo.desc(), Match.created_at.asc())).all()
    )
    entries: List[Tuple[str, Match, Optional[int], Innings, Innings]] = []

    for match in matches:
        innings_rows = list(
            db.scalars(
                select(Innings)
                .where(Innings.match_id == match.id)
                .order_by(Innings.innings_number.asc())
            ).all()
        )
        if match.is_demo:
            by_number = {inn.innings_number: inn for inn in innings_rows}
            for odd in sorted(n for n in by_number if n % 2 == 1):
                inn1 = by_number[odd]
                inn2 = by_number.get(odd + 1)
                if inn2 is None:
                    continue
                if _is_valid_completed_pair(inn1, inn2):
                    match_number = (odd + 1) // 2
                    history_id = f"{match.id}-m{match_number}"
                    entries.append((history_id, match, match_number, inn1, inn2))
        else:
            if match.status != "completed" or len(innings_rows) != 2:
                continue
            inn1, inn2 = innings_rows[0], innings_rows[1]
            if _is_valid_completed_pair(inn1, inn2):
                entries.append((match.id, match, None, inn1, inn2))

    def _sort_key(item: Tuple[str, Match, Optional[int], Innings, Innings]):
        _hid, _m, _num, inn1, inn2 = item
        ts = inn2.updated_at or inn2.created_at or inn1.updated_at
        if ts is None:
            ts = datetime.min.replace(tzinfo=timezone.utc)
        elif ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        return (ts, inn2.innings_number)

    entries.sort(key=_sort_key, reverse=True)
    return entries


def list_completed_matches(db: Session) -> CompletedMatchesListResponse:
    """List genuinely completed matches newest first (read-only)."""
    entries = _collect_completed_entries(db)
    all_innings_ids = [inn.id for _h, _m, _n, i1, i2 in entries for inn in (i1, i2)]
    agg_map = _get_innings_ball_aggregates(db, all_innings_ids)

    summaries: List[CompletedMatchSummary] = []
    for history_id, match, match_number, inn1, inn2 in entries:
        result_text, winner = _calculate_match_result(inn1, inn2)
        agg1 = agg_map.get(inn1.id, (0, 0, 0, 0))
        agg2 = agg_map.get(inn2.id, (0, 0, 0, 0))
        w1 = _build_innings_consistency_warning(inn1, *agg1)
        w2 = _build_innings_consistency_warning(inn2, *agg2)

        summaries.append(
            CompletedMatchSummary(
                history_id=history_id,
                match_id=match.id,
                match_number=match_number,
                title=match.title,
                format=match.format,
                overs_limit=match.overs_limit,
                venue=match.venue,
                status="completed",
                result=result_text,
                winner=winner,
                completed_at=inn2.updated_at or inn2.created_at,
                has_data_warning=bool(w1 or w2),
                innings_1=InningsSummary(**build_innings_summary(inn1)),
                innings_2=InningsSummary(**build_innings_summary(inn2)),
            )
        )

    return CompletedMatchesListResponse(total=len(summaries), matches=summaries)


def get_completed_match_detail(db: Session, history_id: str) -> CompletedMatchDetailResponse:
    """Return full two-innings scorecards, result, warnings, and ball-by-ball commentary."""
    entries = _collect_completed_entries(db)
    matched = next((e for e in entries if e[0] == history_id), None)
    if matched is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Completed match '{history_id}' not found.",
        )

    _hid, match, match_number, inn1, inn2 = matched
    result_text, winner = _calculate_match_result(inn1, inn2)

    innings_details: List[CompletedInningsDetail] = []
    warnings: List[str] = []

    for inn in (inn1, inn2):
        balls = list(
            db.scalars(
                select(Ball)
                .where(Ball.innings_id == inn.id)
                .order_by(Ball.seq.asc())
            ).all()
        )
        calc_runs = sum(b.total_runs for b in balls)
        calc_wkts = sum(1 for b in balls if b.is_wicket)
        calc_legal = sum(1 for b in balls if b.is_legal)
        calc_extras = sum(b.extra_runs for b in balls)
        warning = _build_innings_consistency_warning(
            inn, calc_runs, calc_wkts, calc_legal, calc_extras
        )
        if warning:
            warnings.append(warning)

        stats = compute_batting_and_bowling_stats(balls)
        summary = build_innings_summary(inn)
        innings_details.append(
            CompletedInningsDetail(
                **summary,
                batting=stats["batting"],
                bowling=stats["bowling"],
                balls=[BallResponse.model_validate(b) for b in balls],
                data_warning=warning,
            )
        )

    return CompletedMatchDetailResponse(
        history_id=history_id,
        match_id=match.id,
        match_number=match_number,
        title=match.title,
        format=match.format,
        overs_limit=match.overs_limit,
        venue=match.venue,
        status="completed",
        result=result_text,
        winner=winner,
        completed_at=inn2.updated_at or inn2.created_at,
        data_warning=" ".join(warnings) if warnings else None,
        innings=innings_details,
    )
