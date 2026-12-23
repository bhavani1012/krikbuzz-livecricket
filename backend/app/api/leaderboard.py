from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.prediction import LeaderboardResponse
from app.services.leaderboard_service import get_match_leaderboard

router = APIRouter(prefix="/api/matches", tags=["Leaderboard"])


@router.get("/{match_id}/leaderboard", response_model=LeaderboardResponse)
def get_leaderboard(
    match_id: str,
    db: Session = Depends(get_db),
) -> LeaderboardResponse:
    """Return fans ranked by total prediction points for the match."""
    return get_match_leaderboard(db, match_id)
