from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_serializer

from app.schemas.ball import BallResponse


def _to_utc_iso(value: Optional[datetime]) -> Optional[str]:
    if value is None:
        return None
    dt = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    return dt.isoformat().replace("+00:00", "Z")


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


class CompletedMatchSummary(BaseModel):
    history_id: str
    match_id: str
    match_number: Optional[int] = None
    title: str
    format: str
    overs_limit: int
    venue: Optional[str] = None
    status: str = "completed"
    result: str
    winner: Optional[str] = None
    completed_at: Optional[datetime] = None
    has_data_warning: bool = False
    innings_1: InningsSummary
    innings_2: InningsSummary

    @field_serializer("completed_at")
    def serialize_completed_at(self, value: Optional[datetime]) -> Optional[str]:
        return _to_utc_iso(value)


class CompletedMatchesListResponse(BaseModel):
    total: int
    matches: list[CompletedMatchSummary]


class CompletedInningsDetail(InningsSummary):
    batting: list[dict]
    bowling: list[dict]
    balls: list[BallResponse]
    data_warning: Optional[str] = None


class CompletedMatchDetailResponse(BaseModel):
    history_id: str
    match_id: str
    match_number: Optional[int] = None
    title: str
    format: str
    overs_limit: int
    venue: Optional[str] = None
    status: str = "completed"
    result: str
    winner: Optional[str] = None
    completed_at: Optional[datetime] = None
    data_warning: Optional[str] = None
    innings: list[CompletedInningsDetail]

    @field_serializer("completed_at")
    def serialize_completed_at(self, value: Optional[datetime]) -> Optional[str]:
        return _to_utc_iso(value)
