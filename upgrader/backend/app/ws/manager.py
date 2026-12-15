import math
import time
from collections import deque
from typing import Any
from fastapi import WebSocket

from app.core.redis_client import publish_ws_event
from app.core.runtime_settings import runtime_config


def _public_drop(drop: dict[str, Any]) -> dict[str, Any]:
    """Live-лента публичная: ник игрока наружу не отдаём вообще (ни в init, ни в live_drop)."""
    return {k: v for k, v in drop.items() if k != "username"}


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []
        self.recent_drops: deque[dict[str, Any]] = deque(maxlen=12)
        self.base_online_offset: int = 240

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)
        await websocket.send_json(
            {
                "type": "init",
                "online_count": self.online_count,
                "recent_drops": [_public_drop(d) for d in self.recent_drops],
            }
        )
        await self.broadcast({"type": "online_count", "count": self.online_count})

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    @property
    def online_count(self) -> int:
        """Shown online number = real connections + configurable base (admin panel) + slow wobble."""
        real = len(self.active_connections)
        base = int(runtime_config.get("online_base", self.base_online_offset))
        jitter = max(0, int(runtime_config.get("online_jitter", 0)))
        wobble = int(jitter * math.sin(time.time() / 45.0)) if jitter else 0
        return max(real, base + wobble + real)

    async def broadcast_local(self, message: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in self.active_connections:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    async def broadcast(self, message: dict[str, Any]) -> None:
        published = await publish_ws_event(message)
        if not published:
            await self.broadcast_local(message)

    async def publish_drop(self, drop_payload: dict[str, Any]) -> None:
        is_sim = str(drop_payload.get("id", "")).startswith("sim-")
        if not is_sim:
            # real players' drops: the admin can hide them or hide the cheap ones
            if not runtime_config.get("live_feed_show_real", True):
                return
            price = float((drop_payload.get("item") or {}).get("price_coins", 0) or 0)
            if price < float(runtime_config.get("live_feed_real_min_price", 0.0)):
                return
        drop_payload = _public_drop(drop_payload)
        drop_payload.setdefault("ts", int(time.time() * 1000))
        self.recent_drops.appendleft(drop_payload)
        await self.broadcast({"type": "live_drop", "drop": drop_payload})


ws_manager = ConnectionManager()
