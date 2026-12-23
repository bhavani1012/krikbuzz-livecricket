from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class BallResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    match_id: str
    innings_id: int
    innings_number: int
    seq: int
    over_number: int
    ball_in_over: int
    over_label: str
    batsman: str
    non_striker: str
    bowler: str
    runs_off_bat: int
    extra_runs: int
    extra_type: Optional[str] = None
    total_runs: int
    is_legal: bool
    is_wicket: bool
    wicket_type: Optional[str] = None
    dismissed_player: Optional[str] = None
    event_type: str
    commentary: Optional[str] = None
    created_at: datetime


class BallsListResponse(BaseModel):
    balls: list[BallResponse]
