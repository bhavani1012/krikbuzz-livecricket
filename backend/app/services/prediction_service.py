from datetime import datetime, timezone
from typing import List

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.ball import Ball
from app.models.innings import Innings
from app.models.prediction import Prediction
from app.models.user import User
from app.schemas.prediction import PredictionCreateRequest
from app.services.match_service import get_match_or_404
from app.services.scoring_service import calculate_bucket, calculate_prediction_points


def _has_over_started(db: Session, match_id: str, innings_number: int, over_number: int) -> bool:
    """Return True if any delivery has already been bowled in or past the requested over."""
    innings = db.scalar(
        select(Innings).where(
            Innings.match_id == match_id,
            Innings.innings_number == innings_number,
        )
    )
    if innings is not None:
        if innings.status == "completed":
            return True
        if innings.legal_balls > (over_number - 1) * 6:
            return True

    # Also catch case where first ball of the over was an illegal extra (wide/noball)
    existing_ball = db.scalar(
        select(Ball.id)
        .where(
            Ball.match_id == match_id,
            Ball.innings_number == innings_number,
            Ball.over_number >= over_number,
        )
        .limit(1)
    )
    return existing_ball is not None


def create_prediction(
    db: Session,
    match_id: str,
    user: User,
    payload: PredictionCreateRequest,
) -> Prediction:
    """Create a prediction for an upcoming over, preventing duplicates and late entries."""
    match = get_match_or_404(db, match_id)

    if payload.over > match.overs_limit:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Over {payload.over} exceeds match limit of {match.overs_limit} overs.",
        )

    if payload.innings < match.current_innings:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Predictions are locked because this innings has already completed.",
        )

    if _has_over_started(db, match_id, payload.innings, payload.over):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Predictions for innings {payload.innings} over {payload.over} are locked because the over has already started.",
        )

    duplicate = db.scalar(
        select(Prediction.id).where(
            Prediction.user_id == user.id,
            Prediction.match_id == match_id,
            Prediction.innings == payload.innings,
            Prediction.over == payload.over,
        )
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted a prediction for this over.",
        )

    prediction = Prediction(
        user_id=user.id,
        match_id=match_id,
        innings=payload.innings,
        over=payload.over,
        bucket=payload.bucket,
        status="pending",
    )
    db.add(prediction)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted a prediction for this over.",
        ) from exc

    db.refresh(prediction)
    return prediction


def score_over_predictions(
    db: Session,
    match_id: str,
    innings_number: int,
    over_number: int,
) -> List[dict]:
    """Score all pending predictions for a completed over. Does not commit on its own."""
    pending = list(
        db.scalars(
            select(Prediction).where(
                Prediction.match_id == match_id,
                Prediction.innings == innings_number,
                Prediction.over == over_number,
                Prediction.status == "pending",
            )
        ).all()
    )
    if not pending:
        return []

    actual_runs = (
        db.scalar(
            select(func.coalesce(func.sum(Ball.total_runs), 0)).where(
                Ball.match_id == match_id,
                Ball.innings_number == innings_number,
                Ball.over_number == over_number,
            )
        )
        or 0
    )
    actual_bucket = calculate_bucket(int(actual_runs))
    now = datetime.now(timezone.utc)
    scored_results: List[dict] = []

    for pred in pending:
        points = calculate_prediction_points(pred.bucket, actual_bucket)
        pred.actual_runs = int(actual_runs)
        pred.actual_bucket = actual_bucket
        pred.points_awarded = points
        pred.status = "scored"
        pred.scored_at = now
        scored_results.append(
            {
                "prediction_id": pred.id,
                "user_id": pred.user_id,
                "innings": innings_number,
                "over": over_number,
                "predicted_bucket": pred.bucket,
                "actual_runs": int(actual_runs),
                "actual_bucket": actual_bucket,
                "points_awarded": points,
            }
        )

    db.flush()
    return scored_results


def get_user_predictions(db: Session, match_id: str, user_id: int) -> List[Prediction]:
    get_match_or_404(db, match_id)
    return list(
        db.scalars(
            select(Prediction)
            .where(Prediction.match_id == match_id, Prediction.user_id == user_id)
            .order_by(Prediction.innings.asc(), Prediction.over.asc())
        ).all()
    )
