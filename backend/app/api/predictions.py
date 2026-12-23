from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.prediction import PredictionCreateRequest, PredictionResponse
from app.services.prediction_service import create_prediction, get_user_predictions

router = APIRouter(prefix="/api/matches", tags=["Predictions"])


@router.post(
    "/{match_id}/predictions",
    response_model=PredictionResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_prediction(
    match_id: str,
    payload: PredictionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PredictionResponse:
    """Submit a run-bucket prediction for an upcoming over."""
    prediction = create_prediction(db, match_id, current_user, payload)
    return PredictionResponse.model_validate(prediction)


@router.get("/{match_id}/predictions/me", response_model=list[PredictionResponse])
def my_predictions(
    match_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PredictionResponse]:
    """Return the authenticated user's predictions for a match."""
    preds = get_user_predictions(db, match_id, current_user.id)
    return [PredictionResponse.model_validate(p) for p in preds]
