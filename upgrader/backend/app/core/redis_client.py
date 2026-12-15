import json
from contextlib import asynccontextmanager
from typing import Any

from fastapi import HTTPException
from redis.asyncio import Redis

from app.core.config import settings

_redis: Redis | None = None
_local_locks: set[str] = set()

WS_CHANNEL = "upgrader:ws:events"


async def init_redis() -> Redis | None:
    global _redis
    if not settings.REDIS_URL:
        return None
    try:
        client = Redis.from_url(settings.REDIS_URL, decode_responses=True)
        await client.ping()
        _redis = client
        return _redis
    except Exception:
        _redis = None
        return None


async def close_redis() -> None:
    global _redis
    if _redis is not None:
        await _redis.aclose()
        _redis = None


def get_redis() -> Redis | None:
    return _redis


async def get_cached_json(key: str) -> Any | None:
    if _redis is None:
        return None
    try:
        raw = await _redis.get(key)
        return json.loads(raw) if raw else None
    except Exception:
        return None


async def set_cached_json(key: str, value: Any, ttl: int | None = None) -> None:
    if _redis is None:
        return
    try:
        await _redis.set(key, json.dumps(value), ex=ttl or settings.CATALOG_CACHE_TTL)
    except Exception:
        pass


async def publish_ws_event(payload: dict[str, Any]) -> bool:
    """Publish WS event to Redis Pub/Sub; returns True if published via Redis."""
    if _redis is None:
        return False
    try:
        await _redis.publish(WS_CHANNEL, json.dumps(payload))
        return True
    except Exception:
        return False


@asynccontextmanager
async def action_lock(lock_key: str, ttl_ms: int = 4000):
    """Distributed double-click / race-condition guard (Redis NX PX or local fallback)."""
    if _redis is not None:
        acquired = await _redis.set(lock_key, "1", nx=True, px=ttl_ms)
        if not acquired:
            raise HTTPException(status_code=429, detail="Action already in progress")
        try:
            yield
        finally:
            try:
                await _redis.delete(lock_key)
            except Exception:
                pass
    else:
        if lock_key in _local_locks:
            raise HTTPException(status_code=429, detail="Action already in progress")
        _local_locks.add(lock_key)
        try:
            yield
        finally:
            _local_locks.discard(lock_key)
