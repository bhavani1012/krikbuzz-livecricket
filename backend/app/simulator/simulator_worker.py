import asyncio
import logging
from typing import Dict, Set

from app import database
from app.core.config import settings
from app.models.match import Match
from app.services.ai_service import generate_ball_commentary, persist_ball_commentary
from app.simulator.match_simulator import SimulationStepResult, step_match
from app.websocket.events import (
    build_ball_event,
    build_commentary_event,
    build_predictions_scored_event,
)
from app.websocket.manager import ws_manager

logger = logging.getLogger(__name__)


class SimulatorWorker:
    """
    Safe singleton lifecycle manager guaranteeing at most one simulator loop
    per match per running backend instance.
    """

    def __init__(self, interval_seconds: float | None = None) -> None:
        self.interval_seconds = (
            interval_seconds
            if interval_seconds is not None
            else settings.SIMULATOR_INTERVAL_SECONDS
        )
        self._tasks: Dict[str, asyncio.Task] = {}
        self._paused: Set[str] = set()
        self._bg_commentary_tasks: Set[asyncio.Task] = set()
        self._lifecycle_lock = asyncio.Lock()
        self._step_locks: Dict[str, asyncio.Lock] = {}

    def _get_step_lock(self, match_id: str) -> asyncio.Lock:
        lock = self._step_locks.get(match_id)
        if lock is None:
            lock = asyncio.Lock()
            self._step_locks[match_id] = lock
        return lock

    def is_running(self, match_id: str) -> bool:
        task = self._tasks.get(match_id)
        return task is not None and not task.done()

    def is_paused(self, match_id: str) -> bool:
        return match_id in self._paused

    async def start(self, match_id: str) -> bool:
        """Start the simulator loop for match_id if not already running. Returns True if newly started."""
        async with self._lifecycle_lock:
            self._paused.discard(match_id)
            if self.is_running(match_id):
                return False
            self._set_match_status(match_id, "live")
            task = asyncio.create_task(
                self._run_loop(match_id), name=f"simulator-{match_id}"
            )
            self._tasks[match_id] = task
            logger.info("Started ball simulator for match '%s' (interval=%.2fs)", match_id, self.interval_seconds)
            return True

    async def pause(self, match_id: str) -> None:
        async with self._lifecycle_lock:
            self._paused.add(match_id)
            self._set_match_status(match_id, "paused")

    async def resume(self, match_id: str) -> None:
        async with self._lifecycle_lock:
            self._paused.discard(match_id)
            if not self.is_running(match_id):
                self._set_match_status(match_id, "live")
                self._tasks[match_id] = asyncio.create_task(
                    self._run_loop(match_id), name=f"simulator-{match_id}"
                )
            else:
                self._set_match_status(match_id, "live")

    async def stop(self, match_id: str) -> None:
        async with self._lifecycle_lock:
            self._paused.discard(match_id)
            task = self._tasks.pop(match_id, None)
        if task is not None and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        self._set_match_status(match_id, "paused")
        logger.info("Stopped ball simulator for match '%s'", match_id)

    async def stop_all(self) -> None:
        async with self._lifecycle_lock:
            tasks = list(self._tasks.values())
            self._tasks.clear()
            self._paused.clear()
        for task in tasks:
            if not task.done():
                task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)

        bg_tasks = list(self._bg_commentary_tasks)
        self._bg_commentary_tasks.clear()
        for t in bg_tasks:
            if not t.done():
                t.cancel()
        if bg_tasks:
            await asyncio.gather(*bg_tasks, return_exceptions=True)

    async def step_once(self, match_id: str) -> SimulationStepResult:
        """Execute a single transactional delivery step, broadcast live, and enqueue AI commentary."""
        step_lock = self._get_step_lock(match_id)
        async with step_lock:
            result = await asyncio.to_thread(self._step_db, match_id)

        # Broadcast ball event immediately after DB commit (never blocked by AI)
        ball_event = build_ball_event(result.ball, scoreboard=result.scoreboard)
        await ws_manager.broadcast_ball(match_id, ball_event)

        if result.scored_predictions and result.completed_over is not None:
            scored_event = build_predictions_scored_event(
                match_id=match_id,
                innings=result.innings_number,
                over=result.completed_over,
                results=result.scored_predictions,
            )
            await ws_manager.broadcast_event(match_id, scored_event)

        # Enqueue asynchronous background AI commentary generation
        commentary_task = asyncio.create_task(
            self._generate_and_save_commentary(match_id, result.ball)
        )
        self._bg_commentary_tasks.add(commentary_task)
        commentary_task.add_done_callback(self._bg_commentary_tasks.discard)

        return result

    def _step_db(self, match_id: str) -> SimulationStepResult:
        db = database.SessionLocal()
        try:
            return step_match(db, match_id)
        finally:
            db.close()

    def _set_match_status(self, match_id: str, new_status: str) -> None:
        db = database.SessionLocal()
        try:
            match = db.get(Match, match_id)
            if match is not None and match.status != "completed":
                match.status = new_status
                db.commit()
        finally:
            db.close()

    async def _generate_and_save_commentary(self, match_id: str, ball_data: dict) -> None:
        try:
            commentary = await generate_ball_commentary(ball_data)
            seq = int(ball_data["seq"])

            def _save():
                db = database.SessionLocal()
                try:
                    persist_ball_commentary(db, match_id, seq, commentary)
                finally:
                    db.close()

            await asyncio.to_thread(_save)
            await ws_manager.broadcast_event(
                match_id,
                build_commentary_event(match_id, seq, commentary),
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Background commentary task failed for %s seq=%s: %s", match_id, ball_data.get("seq"), exc)

    async def _run_loop(self, match_id: str) -> None:
        try:
            while True:
                await asyncio.sleep(self.interval_seconds)
                if match_id in self._paused:
                    continue
                try:
                    await self.step_once(match_id)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    logger.exception("Error generating ball for match '%s': %s", match_id, exc)
        except asyncio.CancelledError:
            logger.debug("Simulator loop cancelled for match '%s'", match_id)
            raise


simulator_worker = SimulatorWorker()
