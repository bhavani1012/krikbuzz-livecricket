from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

PredictionBucket = Literal["0-5", "6-10", "11+"]


class PredictionCreateRequest(BaseModel):
    innings: int = Field(..., ge=1)
    over: int = Field(..., ge=1)
    bucket: PredictionBucket


class PredictionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    match_id: str
    innings: int
    over: int
    bucket: str
    actual_runs: Optional[int] = None
    actual_bucket: Optional[str] = None
    points_awarded: Optional[int] = None
    status: str
    created_at: datetime
    scored_at: Optional[datetime] = None


class LeaderboardEntry(BaseModel):
    rank: int
    user_id: int
    name: str
    total_points: int
    predictions_count: int
    scored_count: int
    exact_hits: int
    adjacent_hits: int


class LeaderboardResponse(BaseModel):
    match_id: str
    leaderboard: list[LeaderboardEntry]
