import asyncio
from dataclasses import dataclass, field
from typing import Any, Dict

from fastapi import WebSocket


@dataclass(eq=False)
class ClientConnection:
    """Represents a single active WebSocket subscriber for a match."""

    websocket: WebSocket
    match_id: str
    last_seq: int = 0
    send_lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    async def send_json(self, payload: Dict[str, Any]) -> None:
        async with self.send_lock:
            await self.websocket.send_json(payload)
