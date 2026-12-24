import asyncio
import time
from collections import defaultdict, deque
from datetime import timezone
from typing import Deque, Dict, List

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.chat import ChatMessage
from app.models.user import User
from app.services.match_service import get_match_or_404
from app.services.moderation_service import moderate_message


class SlidingWindowRateLimiter:
    """Per-user sliding-window rate limiter (default: 5 messages per 10 seconds)."""

    def __init__(self, max_messages: int, window_seconds: int) -> None:
        self.max_messages = max_messages
        self.window_seconds = window_seconds
        self._buckets: Dict[int, Deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    async def check_and_record(self, user_id: int) -> None:
        async with self._lock:
            now = time.monotonic()
            cutoff = now - self.window_seconds
            timestamps = self._buckets[user_id]
            while timestamps and timestamps[0] <= cutoff:
                timestamps.popleft()
            if len(timestamps) >= self.max_messages:
                retry_after = max(1, int(self.window_seconds - (now - timestamps[0])) + 1)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Rate limit exceeded. Maximum {self.max_messages} messages per {self.window_seconds} seconds.",
                    headers={"Retry-After": str(retry_after)},
                )
            timestamps.append(now)

    def reset(self) -> None:
        self._buckets.clear()


chat_rate_limiter = SlidingWindowRateLimiter(
    max_messages=settings.CHAT_MAX_MESSAGES,
    window_seconds=settings.CHAT_WINDOW_SECONDS,
)


async def post_chat_message(
    db: Session,
    match_id: str,
    user: User,
    text: str,
) -> ChatMessage:
    """Validate, rate-limit, moderate, and persist a live chat message."""
    get_match_or_404(db, match_id)
    cleaned_text = text.strip()
    if not cleaned_text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Message text cannot be empty.",
        )

    await chat_rate_limiter.check_and_record(user.id)

    moderation = await moderate_message(cleaned_text)
    if not moderation.allowed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=moderation.reason or "Message blocked by moderation.",
        )

    message = ChatMessage(
        match_id=match_id,
        user_id=user.id,
        user_name=user.name,
        text=cleaned_text,
        moderation_status="approved",
    )
    db.add(message)
    db.commit()
    db.refresh(message)
    return message


def get_chat_history(db: Session, match_id: str, limit: int = 50) -> List[ChatMessage]:
    get_match_or_404(db, match_id)
    safe_limit = max(1, min(limit, 200))
    rows = list(
        db.scalars(
            select(ChatMessage)
            .where(
                ChatMessage.match_id == match_id,
                ChatMessage.moderation_status == "approved",
            )
            .order_by(ChatMessage.id.desc())
            .limit(safe_limit)
        ).all()
    )
    rows.reverse()
    return rows


def serialize_chat_message(message: ChatMessage) -> dict:
    created_at_iso = None
    if message.created_at is not None:
        dt = message.created_at
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            dt = dt.astimezone(timezone.utc)
        created_at_iso = dt.isoformat().replace("+00:00", "Z")
    return {
        "id": message.id,
        "match_id": message.match_id,
        "user_id": message.user_id,
        "user_name": message.user_name,
        "text": message.text,
        "created_at": created_at_iso,
    }
