from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.ask import AskRequest, AskResponse
from app.services.ai_service import ask_the_match

router = APIRouter(prefix="/api/matches", tags=["Ask AI"])


@router.post("/{match_id}/ask", response_model=AskResponse)
async def ask_match(
    match_id: str,
    payload: AskRequest,
    db: Session = Depends(get_db),
) -> AskResponse:
    """Answer a match question strictly grounded in SQLite statistics."""
    answer = await ask_the_match(db, match_id, payload.question)
    return AskResponse(answer=answer)
