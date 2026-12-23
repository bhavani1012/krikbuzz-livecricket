import asyncio
import logging
from collections import defaultdict
from typing import Any, Dict, List, Set

from fastapi import WebSocket

from app.websocket.connection import ClientConnection
from app.websocket.events import build_ball_event

logger = logging.getLogger(__name__)


class ConnectionManager:
    """
    Manages WebSocket connections per match with race-free replay synchronization.
    """

    def __init__(self) -> None:
        self._connections: Dict[str, Set[ClientConnection]] = defaultdict(set)
        self._match_locks: Dict[str, asyncio.Lock] = {}
        self._registry_lock = asyncio.Lock()

    async def _get_match_lock(self, match_id: str) -> asyncio.Lock:
        async with self._registry_lock:
            lock = self._match_locks.get(match_id)
            if lock is None:
                lock = asyncio.Lock()
                self._match_locks[match_id] = lock
            return lock

    async def connect_and_replay(
        self,
        websocket: WebSocket,
        match_id: str,
        since: int,
        fetch_missed_balls,
    ) -> ClientConnection:
        """
        Accept socket, replay all balls with seq > since in ascending order,
        and subscribe to live updates under the per-match lock so no balls
        are lost or duplicated between replay and live streaming.
        """
        await websocket.accept()
        safe_since = max(0, int(since))
        conn = ClientConnection(websocket=websocket, match_id=match_id, last_seq=safe_since)
        lock = await self._get_match_lock(match_id)

        async with lock:
            missed_balls: List[Dict[str, Any]] = fetch_missed_balls(match_id, safe_since)
            for ball_data in missed_balls:
                seq = int(ball_data["seq"])
                if seq <= conn.last_seq:
                    continue
                payload = build_ball_event(ball_data)
                await conn.send_json(payload)
                conn.last_seq = seq
            self._connections[match_id].add(conn)

        logger.debug(
            "WebSocket connected match=%s since=%s replayed=%s active=%s",
            match_id,
            safe_since,
            len(missed_balls),
            len(self._connections[match_id]),
        )
        return conn

    async def disconnect(self, conn: ClientConnection) -> None:
        lock = await self._get_match_lock(conn.match_id)
        async with lock:
            conns = self._connections.get(conn.match_id)
            if conns and conn in conns:
                conns.discard(conn)
            if conns is not None and len(conns) == 0:
                self._connections.pop(conn.match_id, None)

    async def broadcast_ball(self, match_id: str, payload: Dict[str, Any]) -> int:
        """Broadcast a ball event only to clients whose last_seq < event.seq."""
        event_seq = int(payload["seq"])
        lock = await self._get_match_lock(match_id)
        disconnected: List[ClientConnection] = []
        sent_count = 0

        async with lock:
            targets = list(self._connections.get(match_id, set()))
            for conn in targets:
                if event_seq <= conn.last_seq:
                    continue
                try:
                    await conn.send_json(payload)
                    conn.last_seq = event_seq
                    sent_count += 1
                except Exception:
                    disconnected.append(conn)
            for dead in disconnected:
                self._connections.get(match_id, set()).discard(dead)
            if match_id in self._connections and not self._connections[match_id]:
                self._connections.pop(match_id, None)

        return sent_count

    async def broadcast_event(self, match_id: str, payload: Dict[str, Any]) -> int:
        """Broadcast non-ball events (chat, commentary, prediction_scored) safely."""
        lock = await self._get_match_lock(match_id)
        disconnected: List[ClientConnection] = []
        sent_count = 0

        async with lock:
            targets = list(self._connections.get(match_id, set()))
            for conn in targets:
                try:
                    await conn.send_json(payload)
                    sent_count += 1
                except Exception:
                    disconnected.append(conn)
            for dead in disconnected:
                self._connections.get(match_id, set()).discard(dead)
            if match_id in self._connections and not self._connections[match_id]:
                self._connections.pop(match_id, None)

        return sent_count

    def active_count(self, match_id: str | None = None) -> int:
        if match_id is not None:
            return len(self._connections.get(match_id, set()))
        return sum(len(s) for s in self._connections.values())


ws_manager = ConnectionManager()
