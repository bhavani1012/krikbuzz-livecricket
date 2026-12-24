from typing import Optional

from fastapi import APIRouter, Body, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_admin
from app.models.ball import Ball
from app.models.user import User
from app.schemas.auth import AdminUsersResponse
from app.schemas.match import SimulateRequest, SimulateResponse
from app.services.auth_service import list_registered_users
from app.services.match_service import get_match_or_404
from app.simulator.simulator_worker import simulator_worker

router = APIRouter(prefix="/api/matches", tags=["Admin"])
users_router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.post("/{match_id}/simulate", response_model=SimulateResponse)
async def control_simulator(
    match_id: str,
    payload: Optional[SimulateRequest] = Body(default=None),
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> SimulateResponse:
    """
    Admin-only simulator control endpoint.
    Supported actions: start, stop, pause, resume, step, status.
    """
    match = get_match_or_404(db, match_id)
    action = payload.action if payload is not None else "start"

    ball_data = None
    scoreboard_data = None

    if action == "start":
        await simulator_worker.start(match_id)
    elif action == "stop":
        await simulator_worker.stop(match_id)
    elif action == "pause":
        await simulator_worker.pause(match_id)
    elif action == "resume":
        await simulator_worker.resume(match_id)
    elif action == "step":
        step_result = await simulator_worker.step_once(match_id)
        ball_data = step_result.ball
        scoreboard_data = step_result.scoreboard
    elif action == "status":
        pass

    db.refresh(match)
    last_seq = (
        db.scalar(select(func.coalesce(func.max(Ball.seq), 0)).where(Ball.match_id == match_id))
        or 0
    )
    return SimulateResponse(
        match_id=match_id,
        action=action,
        running=simulator_worker.is_running(match_id) and not simulator_worker.is_paused(match_id),
        status=match.status,
        last_seq=int(last_seq),
        ball=ball_data,
        scoreboard=scoreboard_data,
    )


@users_router.get("/users", response_model=AdminUsersResponse)
def get_registered_users(
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminUsersResponse:
    """Admin-only list of registered users (safe fields only; never exposes password_hash)."""
    return list_registered_users(db)
