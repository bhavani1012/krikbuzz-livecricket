from datetime import datetime, timezone
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.innings import Innings
    from app.models.match import Match


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Ball(Base):
    __tablename__ = "balls"
    __table_args__ = (
        UniqueConstraint("match_id", "seq", name="uq_balls_match_seq"),
        Index("ix_balls_match_innings_over", "match_id", "innings_number", "over_number"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    match_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("matches.id", ondelete="CASCADE"), index=True, nullable=False
    )
    innings_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("innings.id", ondelete="CASCADE"), index=True, nullable=False
    )
    innings_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    seq: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    over_number: Mapped[int] = mapped_column(Integer, nullable=False)  # 1-indexed over
    ball_in_over: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..6
    over_label: Mapped[str] = mapped_column(String(16), nullable=False)  # e.g., "0.1", "0.6"

    batsman: Mapped[str] = mapped_column(String(120), nullable=False)
    non_striker: Mapped[str] = mapped_column(String(120), nullable=False)
    bowler: Mapped[str] = mapped_column(String(120), nullable=False)

    runs_off_bat: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    extra_runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    extra_type: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True
    )  # wide | noball | bye | legbye
    total_runs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    is_legal: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_wicket: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    wicket_type: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    dismissed_player: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    event_type: Mapped[str] = mapped_column(String(20), nullable=False)
    commentary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    match: Mapped["Match"] = relationship("Match", back_populates="balls")
    innings: Mapped["Innings"] = relationship("Innings", back_populates="balls")
