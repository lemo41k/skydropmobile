import asyncio
import json
import secrets
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.v1 import auth, battles, case_battles, catalog, ops, packs, promos, provably_fair, upgrade, vip
from app.api.v1.catalog import _catalog_item_dto
from app.core.config import settings
from app.core.redis_client import WS_CHANNEL, close_redis, get_redis, init_redis
from app.core.runtime_settings import load_runtime_settings, runtime_config
from app.db.models import Base, ItemCatalog
from app.db.seed import seed_initial_data
from app.db.session import AsyncSessionLocal, engine, ensure_columns
from app.services.price_sync import price_sync_loop
from app.ws.manager import ws_manager

BOT_USERNAMES = [
    "kacper_cs",
    "mikey777",
    "szymonPL",
    "denis_awp",
    "vanya_gg",
    "darkwolf",
    "marcin99",
    "luka_k",
    "artem_xs",
    "kubix",
    "dawid_pl",
    "nikita04",
    "tomek_x",
    "stas_rush",
    "oleg_drop",
    "matix",
]


async def _pick_random_drop_item():
    async with AsyncSessionLocal() as db:
        # Weighted mix: mostly $1.50..$250 skins/stickers/knives
        big_share = max(0.0, min(1.0, float(runtime_config.get("live_feed_big_share", 0.3))))
        small_min = max(0.0, float(runtime_config.get("live_feed_min_price", 1.5)))
        big_min = max(small_min, float(runtime_config.get("live_feed_big_min_price", 40.0)))
        min_p = big_min if secrets.randbelow(1000) < int(big_share * 1000) else small_min
        item = (
            await db.execute(
                select(ItemCatalog)
                .where(
                    ItemCatalog.price_coins >= min_p,
                    ItemCatalog.item_type.in_(["skin", "sticker"]),
                )
                .order_by(func.random())
                .limit(1)
            )
        ).scalar_one_or_none()
        if not item:
            return None
        return {
            "id": f"sim-{secrets.token_hex(6)}",
            "username": BOT_USERNAMES[secrets.randbelow(len(BOT_USERNAMES))],
            "mode": "upgrade" if secrets.randbelow(4) != 0 else "battle",
            "item": _catalog_item_dto(item),
        }


async def _online_loop():
    """The shown online number wobbles (online_jitter): push it to everyone every few seconds."""
    while True:
        await asyncio.sleep(12)
        try:
            if int(runtime_config.get("online_jitter", 0)) > 0 and ws_manager.active_connections:
                await ws_manager.broadcast({"type": "online_count", "count": ws_manager.online_count})
        except asyncio.CancelledError:
            break
        except Exception:
            pass


async def _live_feed_loop():
    while True:
        await asyncio.sleep(max(0.5, float(runtime_config.get("live_feed_interval", 1.0))))
        if not runtime_config.get("live_feed_enabled", True):
            continue
        try:
            drop = await _pick_random_drop_item()
            if drop:
                await ws_manager.publish_drop(drop)
        except asyncio.CancelledError:
            break
        except Exception:
            pass


async def _redis_ws_subscriber():
    redis = get_redis()
    if redis is None:
        return
    pubsub = redis.pubsub()
    await pubsub.subscribe(WS_CHANNEL)
    try:
        async for msg in pubsub.listen():
            if msg.get("type") == "message":
                try:
                    payload = json.loads(msg["data"])
                    if payload.get("type") == "live_drop" and payload.get("drop"):
                        drop = payload["drop"]
                        if not any(d.get("id") == drop.get("id") for d in ws_manager.recent_drops):
                            ws_manager.recent_drops.appendleft(drop)
                    await ws_manager.broadcast_local(payload)
                except Exception:
                    pass
    except asyncio.CancelledError:
        await pubsub.unsubscribe(WS_CHANNEL)
        await pubsub.aclose()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_redis()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(ensure_columns)
    async with AsyncSessionLocal() as db:
        await seed_initial_data(db)
        await load_runtime_settings(db)

    # Pre-populate live feed with 12 realistic drops (staggered timestamps, newest first)
    now_ms = int(time.time() * 1000)
    for i in range(12):
        drop = await _pick_random_drop_item()
        if drop:
            drop["ts"] = now_ms - i * 4000
            ws_manager.recent_drops.append(drop)

    feed_task = asyncio.create_task(_live_feed_loop())
    online_task = asyncio.create_task(_online_loop())
    battle_sim_task = asyncio.create_task(battles.simulated_battles_loop())
    price_task = asyncio.create_task(price_sync_loop(600))
    sub_task = asyncio.create_task(_redis_ws_subscriber()) if get_redis() else None
    try:
        yield
    finally:
        feed_task.cancel()
        online_task.cancel()
        battle_sim_task.cancel()
        price_task.cancel()
        if sub_task:
            sub_task.cancel()
        await close_redis()


app = FastAPI(title=settings.PROJECT_NAME, lifespan=lifespan)

async def _maintenance_guard(request: Request, call_next):
    """Maintenance mode: every action that changes something is refused with 503 (reads, sign-in and the
    admin panel keep working, so the owner can still log in and switch the mode off)."""
    if runtime_config.get("maintenance_mode") and request.method not in ("GET", "HEAD", "OPTIONS"):
        path = request.url.path
        prefix = settings.API_V1_PREFIX
        exempt = (f"{prefix}/auth/", f"{prefix}/site/", f"{prefix}{settings.OPS_API_PREFIX}")
        if path.startswith(prefix) and not path.startswith(exempt):
            return JSONResponse(
                status_code=503,
                content={"detail": "Технические работы. Скоро вернёмся! / Maintenance, we will be back soon."},
            )
    return await call_next(request)


app.add_middleware(BaseHTTPMiddleware, dispatch=_maintenance_guard)  # added first = inside CORS, so CORS headers stay
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(auth.users_router, prefix=settings.API_V1_PREFIX)
app.include_router(catalog.router, prefix=settings.API_V1_PREFIX)
app.include_router(upgrade.router, prefix=settings.API_V1_PREFIX)
app.include_router(packs.router, prefix=settings.API_V1_PREFIX)
app.include_router(battles.router, prefix=settings.API_V1_PREFIX)
app.include_router(case_battles.router, prefix=settings.API_V1_PREFIX)
app.include_router(vip.router, prefix=settings.API_V1_PREFIX)
app.include_router(provably_fair.router, prefix=settings.API_V1_PREFIX)
app.include_router(promos.router, prefix=settings.API_V1_PREFIX)
app.include_router(ops.router, prefix=settings.API_V1_PREFIX)


@app.get(f"{settings.API_V1_PREFIX}/site/status")
async def site_status():
    """Public: maintenance flag and the announcement banner text."""
    return {
        "maintenance": bool(runtime_config.get("maintenance_mode")),
        "announcement": str(runtime_config.get("announcement_text") or ""),
        "feed_visible": bool(runtime_config.get("live_feed_visible", True)),
        "feed_rows": max(3, min(12, int(runtime_config.get("live_feed_rows", 9)))),
        "online_visible": bool(runtime_config.get("online_visible", True)),
    }


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.websocket("/ws/live")
async def websocket_live(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
        await ws_manager.broadcast({"type": "online_count", "count": ws_manager.online_count})


# --- Serve the built frontend (used on Render / in Docker: one service for site + API) ---
from pathlib import Path as _Path  # noqa: E402

from fastapi import HTTPException as _HTTPException  # noqa: E402
from fastapi.responses import FileResponse as _FileResponse  # noqa: E402

_STATIC_DIR = _Path(__file__).resolve().parent.parent / "static"
if (_STATIC_DIR / "index.html").exists():

    @app.get("/{full_path:path}", include_in_schema=False)
    async def _serve_frontend(full_path: str):
        if full_path.startswith(("api/", "ws/")) or full_path in ("api", "ws"):
            raise _HTTPException(status_code=404)
        candidate = (_STATIC_DIR / full_path).resolve()
        if full_path and candidate.is_file() and _STATIC_DIR in candidate.parents:
            return _FileResponse(candidate)
        return _FileResponse(_STATIC_DIR / "index.html")
