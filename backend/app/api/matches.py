from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.ball import BallResponse, BallsListResponse
from app.schemas.match import MatchesListResponse, MatchSummary
from app.services.match_service import (
    ensure_demo_match,
    get_balls_since,
    get_match_or_404,
    get_match_summary,
    list_matches,
)

router = APIRouter(prefix="/api/matches", tags=["Matches"])


@router.get("", response_model=MatchesListResponse)
def get_matches(db: Session = Depends(get_db)) -> MatchesListResponse:
    """Return available matches (including the permanent 'demo' match) with current scoreboards."""
    ensure_demo_match(db)
    return MatchesListResponse(matches=list_matches(db))


@router.get("/{match_id}", response_model=MatchSummary)
def get_match_detail(match_id: str, db: Session = Depends(get_db)) -> MatchSummary:
    """Return detailed scoreboard and innings summary for a single match."""
    match = get_match_or_404(db, match_id)
    return get_match_summary(db, match)


@router.get("/{match_id}/balls", response_model=BallsListResponse)
def get_match_balls(
    match_id: str,
    since: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> BallsListResponse:
    """Return every stored ball after the supplied sequence number in ascending order."""
    balls = get_balls_since(db, match_id, since=since)
    return BallsListResponse(balls=[BallResponse.model_validate(b) for b in balls])
