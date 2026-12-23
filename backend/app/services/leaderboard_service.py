from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models.prediction import Prediction
from app.models.user import User
from app.schemas.prediction import LeaderboardEntry, LeaderboardResponse
from app.services.match_service import get_match_or_404


def get_match_leaderboard(db: Session, match_id: str) -> LeaderboardResponse:
    """Rank users by total prediction points for the given match."""
    get_match_or_404(db, match_id)

    total_points_expr = func.coalesce(func.sum(Prediction.points_awarded), 0)
    predictions_count_expr = func.count(Prediction.id)
    scored_count_expr = func.coalesce(
        func.sum(case((Prediction.status == "scored", 1), else_=0)), 0
    )
    exact_hits_expr = func.coalesce(
        func.sum(case((Prediction.points_awarded == 10, 1), else_=0)), 0
    )
    adjacent_hits_expr = func.coalesce(
        func.sum(case((Prediction.points_awarded == 3, 1), else_=0)), 0
    )

    stmt = (
        select(
            User.id,
            User.name,
            total_points_expr.label("total_points"),
            predictions_count_expr.label("predictions_count"),
            scored_count_expr.label("scored_count"),
            exact_hits_expr.label("exact_hits"),
            adjacent_hits_expr.label("adjacent_hits"),
        )
        .join(Prediction, Prediction.user_id == User.id)
        .where(Prediction.match_id == match_id)
        .group_by(User.id, User.name)
        .order_by(
            total_points_expr.desc(),
            exact_hits_expr.desc(),
            adjacent_hits_expr.desc(),
            User.name.asc(),
        )
    )

    rows = db.execute(stmt).all()
    entries: list[LeaderboardEntry] = []
    for idx, row in enumerate(rows, start=1):
        entries.append(
            LeaderboardEntry(
                rank=idx,
                user_id=row.id,
                name=row.name,
                total_points=int(row.total_points),
                predictions_count=int(row.predictions_count),
                scored_count=int(row.scored_count),
                exact_hits=int(row.exact_hits),
                adjacent_hits=int(row.adjacent_hits),
            )
        )

    return LeaderboardResponse(match_id=match_id, leaderboard=entries)
