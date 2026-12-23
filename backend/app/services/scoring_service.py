from collections import defaultdict
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ball import Ball
from app.models.innings import Innings
from app.models.match import Match

BUCKET_ORDER = ["0-5", "6-10", "11+"]


def format_overs(legal_balls: int) -> str:
    """Convert legal delivery count to cricket overs notation (e.g., 6 -> '1.0', 7 -> '1.1')."""
    if legal_balls < 0:
        raise ValueError("legal_balls cannot be negative.")
    completed = legal_balls // 6
    remainder = legal_balls % 6
    return f"{completed}.{remainder}"


def calculate_run_rate(total_runs: int, legal_balls: int) -> float:
    """Compute runs per over rounded to 2 decimal places."""
    if legal_balls <= 0:
        return 0.0
    overs_decimal = legal_balls / 6.0
    return round(total_runs / overs_decimal, 2)


def calculate_bucket(runs: int) -> str:
    """Map an over's total runs to a prediction bucket."""
    if runs <= 5:
        return "0-5"
    if runs <= 10:
        return "6-10"
    return "11+"


def calculate_prediction_points(predicted_bucket: str, actual_bucket: str) -> int:
    """Award 10 points for exact bucket, 3 for adjacent, 0 otherwise."""
    if predicted_bucket not in BUCKET_ORDER or actual_bucket not in BUCKET_ORDER:
        return 0
    distance = abs(BUCKET_ORDER.index(predicted_bucket) - BUCKET_ORDER.index(actual_bucket))
    if distance == 0:
        return 10
    if distance == 1:
        return 3
    return 0


def apply_ball_to_innings(innings: Innings, ball: Ball) -> Innings:
    """Update innings aggregate totals with a single delivery."""
    innings.total_runs += ball.total_runs
    if ball.is_legal:
        innings.legal_balls += 1
    if ball.is_wicket:
        innings.wickets += 1

    if ball.extra_runs > 0:
        innings.extras += ball.extra_runs
        if ball.extra_type == "wide":
            innings.wides += ball.extra_runs
        elif ball.extra_type == "noball":
            innings.no_balls += ball.extra_runs
        elif ball.extra_type == "bye":
            innings.byes += ball.extra_runs
        elif ball.extra_type == "legbye":
            innings.leg_byes += ball.extra_runs

    return innings


def recalculate_innings(db: Session, innings: Innings) -> Innings:
    """Recompute an innings' scoreboard from all persisted Ball records."""
    balls = list(
        db.scalars(
            select(Ball)
            .where(Ball.innings_id == innings.id)
            .order_by(Ball.seq.asc())
        ).all()
    )
    innings.total_runs = 0
    innings.wickets = 0
    innings.legal_balls = 0
    innings.extras = 0
    innings.wides = 0
    innings.no_balls = 0
    innings.byes = 0
    innings.leg_byes = 0

    for ball in balls:
        apply_ball_to_innings(innings, ball)

    db.flush()
    return innings


def compute_batting_and_bowling_stats(balls: List[Ball]) -> Dict[str, Any]:
    """Compute batting and bowling scorecards strictly from persisted balls."""
    batters: Dict[str, Dict[str, Any]] = {}
    bowlers: Dict[str, Dict[str, Any]] = {}

    for ball in balls:
        # Batter stats
        bat = batters.setdefault(
            ball.batsman,
            {
                "name": ball.batsman,
                "runs": 0,
                "balls": 0,
                "fours": 0,
                "sixes": 0,
                "strike_rate": 0.0,
                "out": False,
                "dismissal": None,
            },
        )
        bat["runs"] += ball.runs_off_bat
        # Wides do not count as balls faced by the batter; no-balls do
        if ball.extra_type != "wide":
            bat["balls"] += 1
        if ball.runs_off_bat == 4:
            bat["fours"] += 1
        elif ball.runs_off_bat == 6:
            bat["sixes"] += 1
        if ball.is_wicket and ball.dismissed_player:
            dismissed_entry = batters.setdefault(
                ball.dismissed_player,
                {
                    "name": ball.dismissed_player,
                    "runs": 0,
                    "balls": 0,
                    "fours": 0,
                    "sixes": 0,
                    "strike_rate": 0.0,
                    "out": False,
                    "dismissal": None,
                },
            )
            dismissed_entry["out"] = True
            dismissed_entry["dismissal"] = ball.wicket_type or "out"

        # Bowler stats
        bowl = bowlers.setdefault(
            ball.bowler,
            {
                "name": ball.bowler,
                "legal_balls": 0,
                "overs": "0.0",
                "runs_conceded": 0,
                "wickets": 0,
                "wides": 0,
                "no_balls": 0,
                "economy": 0.0,
            },
        )
        if ball.is_legal:
            bowl["legal_balls"] += 1
        # Byes and leg-byes are not charged to the bowler
        if ball.extra_type not in {"bye", "legbye"}:
            bowl["runs_conceded"] += ball.total_runs
        if ball.extra_type == "wide":
            bowl["wides"] += ball.extra_runs
        elif ball.extra_type == "noball":
            bowl["no_balls"] += ball.extra_runs
        if ball.is_wicket and (ball.wicket_type or "").lower() != "run out":
            bowl["wickets"] += 1

    for b in batters.values():
        b["strike_rate"] = round((b["runs"] / b["balls"]) * 100.0, 2) if b["balls"] > 0 else 0.0
    for bw in bowlers.values():
        bw["overs"] = format_overs(bw["legal_balls"])
        bw["economy"] = calculate_run_rate(bw["runs_conceded"], bw["legal_balls"])

    batting_list = sorted(batters.values(), key=lambda x: (-x["runs"], x["balls"], x["name"]))
    bowling_list = sorted(
        bowlers.values(), key=lambda x: (-x["wickets"], x["economy"], x["name"])
    )
    return {"batting": batting_list, "bowling": bowling_list}


def build_innings_summary(innings: Innings) -> Dict[str, Any]:
    return {
        "innings_number": innings.innings_number,
        "batting_team": innings.batting_team,
        "bowling_team": innings.bowling_team,
        "total_runs": innings.total_runs,
        "wickets": innings.wickets,
        "legal_balls": innings.legal_balls,
        "overs": format_overs(innings.legal_balls),
        "run_rate": calculate_run_rate(innings.total_runs, innings.legal_balls),
        "extras": innings.extras,
        "wides": innings.wides,
        "no_balls": innings.no_balls,
        "byes": innings.byes,
        "leg_byes": innings.leg_byes,
        "target": innings.target,
        "status": innings.status,
    }


def get_match_scoreboard(db: Session, match: Match) -> Dict[str, Any]:
    """Build complete live scoreboard snapshot for a match."""
    innings_rows = list(
        db.scalars(
            select(Innings)
            .where(Innings.match_id == match.id)
            .order_by(Innings.innings_number.asc())
        ).all()
    )
    current_innings: Optional[Innings] = None
    for inn in innings_rows:
        if inn.innings_number == match.current_innings:
            current_innings = inn
            break
    if current_innings is None and innings_rows:
        current_innings = innings_rows[-1]

    if current_innings is None:
        return {
            "batting_team": match.team_a,
            "bowling_team": match.team_b,
            "innings": 1,
            "runs": 0,
            "wickets": 0,
            "legal_balls": 0,
            "overs": "0.0",
            "run_rate": 0.0,
            "extras": 0,
            "wides": 0,
            "no_balls": 0,
            "byes": 0,
            "leg_byes": 0,
            "target": None,
            "last_seq": 0,
            "current_over": 1,
            "recent_balls": [],
            "last_ball": None,
            "top_scorer": None,
            "top_bowler": None,
            "batting": [],
            "bowling": [],
        }

    current_balls = list(
        db.scalars(
            select(Ball)
            .where(Ball.innings_id == current_innings.id)
            .order_by(Ball.seq.asc())
        ).all()
    )
    stats = compute_batting_and_bowling_stats(current_balls)
    last_ball = current_balls[-1] if current_balls else None

    recent_balls = [
        {
            "seq": b.seq,
            "over_label": b.over_label,
            "event_type": b.event_type,
            "runs": b.total_runs,
            "extra_type": b.extra_type,
            "is_wicket": b.is_wicket,
            "is_legal": b.is_legal,
        }
        for b in current_balls[-12:]
    ]

    last_seq = (
        db.scalar(
            select(Ball.seq)
            .where(Ball.match_id == match.id)
            .order_by(Ball.seq.desc())
            .limit(1)
        )
        or 0
    )

    return {
        "batting_team": current_innings.batting_team,
        "bowling_team": current_innings.bowling_team,
        "innings": current_innings.innings_number,
        "runs": current_innings.total_runs,
        "wickets": current_innings.wickets,
        "legal_balls": current_innings.legal_balls,
        "overs": format_overs(current_innings.legal_balls),
        "run_rate": calculate_run_rate(current_innings.total_runs, current_innings.legal_balls),
        "extras": current_innings.extras,
        "wides": current_innings.wides,
        "no_balls": current_innings.no_balls,
        "byes": current_innings.byes,
        "leg_byes": current_innings.leg_byes,
        "target": current_innings.target,
        "last_seq": last_seq,
        "current_over": (current_innings.legal_balls // 6) + 1,
        "recent_balls": recent_balls,
        "last_ball": (
            {
                "seq": last_ball.seq,
                "over_label": last_ball.over_label,
                "batsman": last_ball.batsman,
                "bowler": last_ball.bowler,
                "event_type": last_ball.event_type,
                "total_runs": last_ball.total_runs,
                "is_wicket": last_ball.is_wicket,
                "commentary": last_ball.commentary,
            }
            if last_ball
            else None
        ),
        "top_scorer": stats["batting"][0] if stats["batting"] else None,
        "top_bowler": stats["bowling"][0] if stats["bowling"] else None,
        "batting": stats["batting"],
        "bowling": stats["bowling"],
    }


def get_match_analytics(db: Session, match: Match) -> Dict[str, Any]:
    """Compute grounded analytics across the entire match from SQLite."""
    innings_rows = list(
        db.scalars(
            select(Innings)
            .where(Innings.match_id == match.id)
            .order_by(Innings.innings_number.asc())
        ).all()
    )
    all_balls = list(
        db.scalars(
            select(Ball).where(Ball.match_id == match.id).order_by(Ball.seq.asc())
        ).all()
    )
    overall_stats = compute_batting_and_bowling_stats(all_balls)

    innings_breakdown: List[Dict[str, Any]] = []
    balls_by_innings: Dict[int, List[Ball]] = defaultdict(list)
    for b in all_balls:
        balls_by_innings[b.innings_number].append(b)

    over_runs: Dict[str, int] = defaultdict(int)
    for b in all_balls:
        over_runs[f"innings_{b.innings_number}_over_{b.over_number}"] += b.total_runs

    for inn in innings_rows:
        inn_balls = balls_by_innings.get(inn.innings_number, [])
        inn_stats = compute_batting_and_bowling_stats(inn_balls)
        summary = build_innings_summary(inn)
        summary["batting"] = inn_stats["batting"]
        summary["bowling"] = inn_stats["bowling"]
        innings_breakdown.append(summary)

    total_match_runs = sum(inn.total_runs for inn in innings_rows)
    total_match_wickets = sum(inn.wickets for inn in innings_rows)
    total_fours = sum(1 for b in all_balls if b.runs_off_bat == 4)
    total_sixes = sum(1 for b in all_balls if b.runs_off_bat == 6)
    total_wides = sum(b.extra_runs for b in all_balls if b.extra_type == "wide")
    total_no_balls = sum(b.extra_runs for b in all_balls if b.extra_type == "noball")
    total_byes = sum(b.extra_runs for b in all_balls if b.extra_type == "bye")
    total_leg_byes = sum(b.extra_runs for b in all_balls if b.extra_type == "legbye")

    top_scorer = overall_stats["batting"][0] if overall_stats["batting"] else None
    top_bowler = (
        sorted(
            overall_stats["bowling"],
            key=lambda x: (-x["wickets"], x["economy"], x["name"]),
        )[0]
        if overall_stats["bowling"]
        else None
    )

    last_six = [
        {
            "seq": b.seq,
            "innings": b.innings_number,
            "over_label": b.over_label,
            "batsman": b.batsman,
            "bowler": b.bowler,
            "event_type": b.event_type,
            "runs_off_bat": b.runs_off_bat,
            "extra_type": b.extra_type,
            "extra_runs": b.extra_runs,
            "total_runs": b.total_runs,
            "is_wicket": b.is_wicket,
            "wicket_type": b.wicket_type,
            "dismissed_player": b.dismissed_player,
        }
        for b in all_balls[-6:]
    ]

    return {
        "match_id": match.id,
        "title": match.title,
        "teams": [match.team_a, match.team_b],
        "format": match.format,
        "status": match.status,
        "current_innings": match.current_innings,
        "total_balls_recorded": len(all_balls),
        "total_match_runs": total_match_runs,
        "total_match_wickets": total_match_wickets,
        "total_fours": total_fours,
        "total_sixes": total_sixes,
        "extras": {
            "total": total_wides + total_no_balls + total_byes + total_leg_byes,
            "wides": total_wides,
            "no_balls": total_no_balls,
            "byes": total_byes,
            "leg_byes": total_leg_byes,
        },
        "top_scorer": top_scorer,
        "top_bowler": top_bowler,
        "batting_scorecard": overall_stats["batting"],
        "bowling_scorecard": overall_stats["bowling"],
        "innings": innings_breakdown,
        "over_runs": dict(over_runs),
        "recent_balls": last_six,
    }
