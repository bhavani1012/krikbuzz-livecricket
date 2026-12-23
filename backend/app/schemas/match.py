from typing import Literal, Optional

from pydantic import BaseModel, Field


class InningsSummary(BaseModel):
    innings_number: int
    batting_team: str
    bowling_team: str
    total_runs: int
    wickets: int
    legal_balls: int
    overs: str
    run_rate: float
    extras: int
    wides: int
    no_balls: int
    byes: int
    leg_byes: int
    target: Optional[int] = None
    status: str


class MatchSummary(BaseModel):
    id: str
    title: str
    team_a: str
    team_b: str
    format: str
    overs_limit: int
    status: str
    current_innings: int
    toss_winner: Optional[str] = None
    toss_decision: Optional[str] = None
    venue: Optional[str] = None
    is_demo: bool
    last_seq: int
    scoreboard: dict
    innings: list[InningsSummary]


class MatchesListResponse(BaseModel):
    matches: list[MatchSummary]


class SimulateRequest(BaseModel):
    action: Literal["start", "stop", "pause", "resume", "step", "status"] = Field(
        default="start"
    )


class SimulateResponse(BaseModel):
    match_id: str
    action: str
    running: bool
    status: str
    last_seq: int
    ball: Optional[dict] = None
    scoreboard: Optional[dict] = None
