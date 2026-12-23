from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.chat import ChatHistoryResponse, ChatMessageRequest, ChatMessageResponse
from app.services.chat_service import (
    get_chat_history,
    post_chat_message,
    serialize_chat_message,
)
from app.websocket.events import build_chat_event
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/api/matches", tags=["Chat"])


@router.get("/{match_id}/chat", response_model=ChatHistoryResponse)
def list_chat_messages(
    match_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> ChatHistoryResponse:
    """Return recent approved chat messages for a match."""
    messages = get_chat_history(db, match_id, limit=limit)
    return ChatHistoryResponse(
        messages=[ChatMessageResponse.model_validate(m) for m in messages]
    )


@router.post(
    "/{match_id}/chat",
    response_model=ChatMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
async def send_chat_message(
    match_id: str,
    payload: ChatMessageRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatMessageResponse:
    """
    Post a live match chat message.
    Requires authentication, enforces 5 msgs / 10s rate limit, runs AI moderation,
    persists accepted messages to SQLite, and broadcasts over WebSocket.
    """
    message = await post_chat_message(db, match_id, current_user, payload.text)
    await ws_manager.broadcast_event(
        match_id,
        build_chat_event(serialize_chat_message(message)),
    )
    return ChatMessageResponse.model_validate(message)
