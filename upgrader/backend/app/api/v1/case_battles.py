"""Case Battles.

2-4 players pick an ordered list of cases, everybody opens the same cases and a game mode decides who wins
everything that dropped. Entry is the total price of the cases and is paid when you join; the owner can delete
a waiting battle (everybody is refunded) and can fill empty slots with bots. The battle starts when every slot
is taken and every human pressed "Ready".

This module is independent from the old skin-duel battles (app/api/v1/battles.py); it only re-uses the bot names
and avatars from there.
"""
import asyncio
import json
import logging
import secrets
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.v1.battles import CASUAL_BOT_NAMES, _bot_avatar
from app.api.v1.catalog import _catalog_item_dto
from app.api.v1.packs import _star_pool
from app.core.provably_fair import generate_server_seed, hash_server_seed
from app.core.redis_client import action_lock
from app.core.runtime_settings import runtime_config
from app.db.case_battle_models import CaseBattle, CaseBattlePlayer
from app.db.cases_seed import CASE_META
from app.db.models import Pack, Transaction, User, UserInventory
from app.db.session import get_db, lock_for_update
from app.services import case_battle_engine as eng
from app.ws.manager import ws_manager

router = APIRouter(prefix="/case-battles", tags=["case-battles"])

# animation timeline (ms) shared with the frontend through the DTO
COUNTDOWN_MS = 3500
ROUND_MS = 6500
FINAL_MS = 3500
# Falling star in battles: chance per single drop (0.0 .. 1.0). A hit upgrades the skin that dropped into one
# worth ~2x its price (same rule as when opening a case). Set 1.0 to test, 0 to turn it off.
BATTLE_STAR_CHANCE = 0.10  # default 10% (changeable live in the admin panel)

MAX_OPEN_PER_CREATOR = 1
STALE_WAITING_MIN = 30
DEFAULT_COLOR = "#3f7cea"

_bg_tasks: set[asyncio.Task] = set()
_last_sweep = 0.0


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _ms(dt: datetime | None) -> int | None:
    dt = _aware(dt)
    return int(dt.timestamp() * 1000) if dt else None


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _effective_status(b: CaseBattle) -> str:
    if b.status == "live" and b.ends_at and _now() >= _aware(b.ends_at):
        return "finished"
    return b.status


def _battle_dto(b: CaseBattle) -> dict:
    status = _effective_status(b)
    started = b.status == "live"
    dto = {
        "id": b.id,
        "creator_id": b.creator_id,
        "mode": b.mode,
        "max_players": b.max_players,
        "status": status,
        "cases": json.loads(b.cases_json or "[]"),
        "cost_per_player": b.cost_per_player,
        "server_seed_hash": b.server_seed_hash,
        "server_seed": b.server_seed if status == "finished" else None,
        "client_seed": b.client_seed,
        "started_at": _ms(b.started_at),
        "ends_at": _ms(b.ends_at),
        "server_now": int(time.time() * 1000),
        "countdown_ms": COUNTDOWN_MS,
        "round_ms": ROUND_MS,
        "final_ms": FINAL_MS,
        "players": [
            {
                "slot_index": p.slot_index,
                "user_id": p.user_id,
                "username": p.username,
                "avatar_url": p.avatar_url,
                "is_bot": p.is_bot,
                "ready": bool(p.ready or p.is_bot),
                "total_value": round(p.total_value, 2) if started else 0.0,
            }
            for p in b.players
        ],
        "drops": json.loads(b.drops_json or "[]") if started else [],
        "winners": json.loads(b.winners_json or "[]") if started else [],
        "scores": json.loads(b.scores_json or "[]") if started else [],
        "prizes": json.loads(b.prizes_json or "{}") if started else {},
        "tiebreak": bool(b.tiebreak) if started else False,
    }
    return dto


async def _get_battle(db: AsyncSession, battle_id: int, lock: bool = False) -> CaseBattle:
    stmt = select(CaseBattle).where(CaseBattle.id == battle_id)
    if lock:
        stmt = lock_for_update(stmt, of=CaseBattle)
    battle = (await db.execute(stmt)).scalar_one_or_none()
    if not battle:
        raise HTTPException(status_code=404, detail="Battle not found")
    return battle


async def _lock_user(db: AsyncSession, user_id: int) -> User:
    return (await db.execute(lock_for_update(select(User).where(User.id == user_id)))).scalar_one()


def _case_snapshot(pack: Pack) -> dict:
    meta = CASE_META.get(pack.slug, {})
    by_price = sorted(pack.items, key=lambda pi: pi.item.price_coins, reverse=True)
    return {
        "slug": pack.slug,
        "title": pack.title,
        "image_url": pack.image_url,
        "price_coins": pack.price_coins,
        "color": meta.get("color", DEFAULT_COLOR),
        "color2": meta.get("color2", meta.get("color", DEFAULT_COLOR)),
        "theme": meta.get("theme", "star"),
        "preview": [
            {"image_url": pi.item.image_url, "name": pi.item.name, "rarity_color": pi.item.rarity_color or "#eb4b4b"}
            for pi in by_price[:3]
        ],
    }


def _pay(db: AsyncSession, user: User, amount: float, tx_type: str, ref: int) -> None:
    before = user.balance
    user.balance = round(user.balance + amount, 2)
    db.add(
        Transaction(
            user_id=user.id,
            tx_type=tx_type,
            amount=amount,
            balance_before=before,
            balance_after=user.balance,
            reference_id=str(ref),
        )
    )


async def _refund_all(battle: CaseBattle, db: AsyncSession) -> None:
    for p in battle.players:
        if p.user_id and not p.is_bot and p.paid > 0:
            u = await _lock_user(db, p.user_id)
            _pay(db, u, p.paid, "cbattle_refund", battle.id)
            p.paid = 0.0


async def _cancel(battle: CaseBattle, db: AsyncSession) -> None:
    await _refund_all(battle, db)
    battle.status = "cancelled"


def _is_full(b: CaseBattle) -> bool:
    return len(b.players) >= b.max_players


def _free_slots(b: CaseBattle) -> list[int]:
    taken = {p.slot_index for p in b.players}
    return [s for s in range(b.max_players) if s not in taken]


def _pick_slot(b: CaseBattle, wanted: int | None) -> int:
    free = _free_slots(b)
    if not free:
        raise HTTPException(status_code=400, detail="Battle is full")
    if wanted is not None:
        if wanted not in free:
            raise HTTPException(status_code=400, detail="This slot is taken")
        return wanted
    if eng.is_team_mode(b.mode):
        # put the newcomer into the team with fewer players
        counts = [0, 0]
        for p in b.players:
            counts[eng.team_of(p.slot_index)] += 1
        team = 0 if counts[0] <= counts[1] else 1
        for s in free:
            if eng.team_of(s) == team:
                return s
    return free[0]


def _schedule(coro) -> None:
    task = asyncio.create_task(coro)
    _bg_tasks.add(task)
    task.add_done_callback(_bg_tasks.discard)


async def _publish_winner_drop_later(battle_id: int, username: str, item: dict, delay_s: float) -> None:
    try:
        await asyncio.sleep(max(0.0, delay_s))
        await ws_manager.publish_drop(
            {
                "id": f"cbtl-{battle_id}",
                "username": username,
                "mode": "battle",
                "item": item,
            }
        )
    except Exception:
        logging.exception("case battle feed publish failed")


# ---------------------------------------------------------------------------
# start / resolve
# ---------------------------------------------------------------------------

def _ready_to_start(b: CaseBattle) -> bool:
    return b.status == "waiting" and _is_full(b) and all(p.ready or p.is_bot for p in b.players)


async def _start_battle(battle: CaseBattle, db: AsyncSession) -> bool:
    """Roll every drop, decide the winner(s), hand out the prizes. Returns False if the battle had to be cancelled."""
    cases = json.loads(battle.cases_json or "[]")
    slugs = list({c["slug"] for c in cases})
    packs = {
        p.slug: p
        for p in (
            await db.execute(select(Pack).where(Pack.slug.in_(slugs), Pack.is_active == True))  # noqa: E712
        ).scalars().all()
        if p.items
    }
    if len(packs) != len(slugs):
        # a case was removed while we were waiting: give everybody their money back
        await _cancel(battle, db)
        return False

    n = battle.max_players
    drops: list[dict] = []
    star_cache: dict[int, list] = {}
    star_chance = float(runtime_config.get("battle_star_chance", BATTLE_STAR_CHANCE))
    prices: list[list[float]] = [[] for _ in range(n)]
    for rnd, c in enumerate(cases):
        pack = packs[c["slug"]]
        weights = [pi.drop_chance for pi in pack.items]
        for slot in range(n):
            r = eng.roll(battle.server_seed, battle.client_seed, slot, rnd)
            item = pack.items[eng.pick_index(weights, r)].item
            drop = {"round": rnd, "slot": slot, "roll": round(r, 6)}
            if star_chance > 0 and eng.star_hit(
                battle.server_seed, battle.client_seed, slot, rnd, star_chance
            ):
                if item.id not in star_cache:
                    star_cache[item.id] = await _star_pool(db, item)
                cands = star_cache[item.id]
                if cands:
                    drop["star"] = True
                    drop["base_item"] = _catalog_item_dto(item)
                    item = cands[eng.star_index(battle.server_seed, battle.client_seed, slot, rnd, len(cands))]
            drop["item"] = _catalog_item_dto(item)
            drops.append(drop)
            prices[slot].append(float(item.price_coins))

    outcome = eng.determine_outcome(battle.mode, prices, battle.server_seed, battle.client_seed)
    pot = [d["item"] for d in drops]
    prizes = eng.split_prizes(pot, outcome.winners)

    by_slot = {p.slot_index: p for p in battle.players}
    for slot, p in by_slot.items():
        p.total_value = round(sum(prices[slot]), 2)

    for slot, items in prizes.items():
        p = by_slot.get(slot)
        if not p or p.is_bot or not p.user_id:
            continue  # bot prizes simply disappear
        for it in items:
            db.add(
                UserInventory(
                    user_id=p.user_id,
                    item_id=int(it["id"]),
                    acquired_price=float(it["price_coins"]),
                    source="case_battle",
                    status="available",
                )
            )

    now = _now()
    battle.drops_json = json.dumps(drops)
    battle.winners_json = json.dumps(outcome.winners)
    battle.scores_json = json.dumps(outcome.scores)
    battle.prizes_json = json.dumps({str(k): v for k, v in prizes.items()})
    battle.tiebreak = outcome.tiebreak
    battle.status = "live"
    battle.started_at = now + timedelta(milliseconds=COUNTDOWN_MS)
    battle.ends_at = battle.started_at + timedelta(milliseconds=len(cases) * ROUND_MS + FINAL_MS)
    return True


async def _finish_request(battle: CaseBattle, db: AsyncSession, started: bool) -> dict:
    """Commit, broadcast and (if the battle just started) schedule the live-feed drop."""
    await db.commit()
    await db.refresh(battle)
    dto = _battle_dto(battle)
    await ws_manager.broadcast({"type": "case_battle_update", "battle": dto})
    if started and battle.status == "live":
        winners = json.loads(battle.winners_json or "[]")
        prizes = json.loads(battle.prizes_json or "{}")
        pool = [it for s in winners for it in prizes.get(str(s), [])]
        if pool and winners:
            top = max(pool, key=lambda x: float(x["price_coins"]))
            name = next((p.username for p in battle.players if p.slot_index == winners[0]), "player")
            delay = (_aware(battle.ends_at) - _now()).total_seconds()
            _schedule(_publish_winner_drop_later(battle.id, name, top, delay))
    return dto


# ---------------------------------------------------------------------------
# request models
# ---------------------------------------------------------------------------

class CreateBattleRequest(BaseModel):
    mode: str
    max_players: int = Field(default=2, ge=2, le=4)
    cases: list[str] = Field(min_length=1, max_length=eng.MAX_ROUNDS)


class JoinRequest(BaseModel):
    slot_index: int | None = Field(default=None, ge=0, le=3)
    confirm: bool = False


class ReadyRequest(BaseModel):
    ready: bool = True


class BotsRequest(BaseModel):
    slot_index: int | None = Field(default=None, ge=0, le=3)
    fill: bool = False
    start: bool = False


# ---------------------------------------------------------------------------
# endpoints
# ---------------------------------------------------------------------------

async def _sweep_stale(db: AsyncSession) -> None:
    """Waiting battles nobody joined for a long time are cancelled and refunded (no background task needed)."""
    global _last_sweep
    if time.monotonic() - _last_sweep < 30:
        return
    _last_sweep = time.monotonic()
    cutoff = _now() - timedelta(minutes=STALE_WAITING_MIN)
    stale = (
        await db.execute(select(CaseBattle).where(CaseBattle.status == "waiting", CaseBattle.created_at < cutoff))
    ).scalars().all()
    for b in stale:
        await _cancel(b, db)
    if stale:
        await db.commit()
        for b in stale:
            await db.refresh(b)
            await ws_manager.broadcast({"type": "case_battle_update", "battle": _battle_dto(b)})


@router.get("")
async def list_case_battles(
    mode: str | None = Query(default=None),
    players: int | None = Query(default=None, ge=2, le=4),
    price_from: float | None = Query(default=None, ge=0),
    price_to: float | None = Query(default=None, ge=0),
    db: AsyncSession = Depends(get_db),
):
    try:
        await _sweep_stale(db)
    except Exception:
        logging.exception("case battle sweep failed")
        await db.rollback()

    def _filters(stmt):
        if mode:
            # a rule set matches both formats: "last_high" and "team_last_high"
            stmt = stmt.where(CaseBattle.mode.in_([mode, eng.TEAM_PREFIX + mode]))
        if players is not None:
            stmt = stmt.where(CaseBattle.max_players == players)
        if price_from is not None:
            stmt = stmt.where(CaseBattle.cost_per_player >= price_from)
        if price_to is not None:
            stmt = stmt.where(CaseBattle.cost_per_player <= price_to)
        return stmt

    waiting = (
        await db.execute(
            _filters(select(CaseBattle).where(CaseBattle.status == "waiting").order_by(desc(CaseBattle.id)).limit(40))
        )
    ).scalars().all()
    live = (
        await db.execute(
            _filters(select(CaseBattle).where(CaseBattle.status == "live").order_by(desc(CaseBattle.id)).limit(12))
        )
    ).scalars().all()
    recent_cut = _now() - timedelta(minutes=5)
    live = [b for b in live if b.ends_at and _aware(b.ends_at) >= recent_cut][:6]
    return {"battles": [_battle_dto(b) for b in [*waiting, *live]]}


@router.get("/history")
async def my_case_battle_history(
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Every battle the player sat in, newest first. The battle number is what support asks for."""
    rows = (
        await db.execute(
            select(CaseBattle)
            .join(CaseBattlePlayer, CaseBattlePlayer.battle_id == CaseBattle.id)
            .where(CaseBattlePlayer.user_id == user.id)
            .order_by(desc(CaseBattle.id))
            .limit(limit)
        )
    ).scalars().all()
    out = []
    for b in rows:
        status = _effective_status(b)
        me = next((p for p in b.players if p.user_id == user.id), None)
        winners = json.loads(b.winners_json or "[]") if b.status == "live" else []
        prizes = json.loads(b.prizes_json or "{}") if b.status == "live" else {}
        won = bool(me and me.slot_index in winners) and status == "finished"
        prize = 0.0
        if won and me:
            prize = round(sum(float(it.get("price_coins", 0)) for it in prizes.get(str(me.slot_index), [])), 2)
        out.append(
            {
                "kind": "case",
                "id": b.id,
                "mode": b.mode,
                "status": status,
                "max_players": b.max_players,
                "cases": len(json.loads(b.cases_json or "[]")),
                "paid": round(me.paid, 2) if me else 0.0,
                "total_value": round(me.total_value, 2) if me and b.status == "live" else 0.0,
                "won": won,
                "prize": prize,
                "players": [p.username for p in b.players],
                "created_at": _ms(b.created_at),
            }
        )
    return {"battles": out}


@router.get("/{battle_id}")
async def get_case_battle(battle_id: int, db: AsyncSession = Depends(get_db)):
    battle = await _get_battle(db, battle_id)
    return {"battle": _battle_dto(battle)}


@router.post("")
async def create_case_battle(
    body: CreateBattleRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not runtime_config.get("case_battles_enabled", True):
        raise HTTPException(status_code=503, detail="Case battles are temporarily disabled")
    if body.mode not in eng.ALL_MODES:
        raise HTTPException(status_code=400, detail="Unknown game mode")
    if not eng.mode_allows_players(body.mode, body.max_players):
        raise HTTPException(status_code=400, detail="2 vs 2 needs exactly 4 players")

    async with action_lock(f"cbattle-create:{user.id}"):
        slugs = list(dict.fromkeys(body.cases))
        packs = {
            p.slug: p
            for p in (
                await db.execute(select(Pack).where(Pack.slug.in_(slugs), Pack.is_active == True))  # noqa: E712
            ).scalars().all()
            if p.items
        }
        if len(packs) != len(slugs):
            raise HTTPException(status_code=400, detail="One of the cases is not available")

        open_count = len(
            (
                await db.execute(
                    select(CaseBattle.id).where(CaseBattle.creator_id == user.id, CaseBattle.status == "waiting")
                )
            ).all()
        )
        if open_count >= MAX_OPEN_PER_CREATOR:
            raise HTTPException(status_code=400, detail="You already have an open battle: finish or delete it first")

        snapshots = [_case_snapshot(packs[s]) for s in body.cases]
        cost = round(sum(c["price_coins"] for c in snapshots), 2)

        locked_user = await _lock_user(db, user.id)
        if locked_user.balance < cost:
            raise HTTPException(status_code=400, detail="Insufficient balance")

        seed = generate_server_seed()
        battle = CaseBattle(
            creator_id=locked_user.id,
            mode=body.mode,
            max_players=body.max_players,
            status="waiting",
            cases_json=json.dumps(snapshots),
            cost_per_player=cost,
            server_seed=seed,
            server_seed_hash=hash_server_seed(seed),
        )
        db.add(battle)
        await db.flush()
        battle.client_seed = f"cb{battle.id}"

        _pay(db, locked_user, -cost, "cbattle_join", battle.id)
        locked_user.xp += max(1, int(cost / 10))
        # added via the FK (not battle.players.append): the collection of a just-flushed object is not loaded yet
        db.add(
            CaseBattlePlayer(
                battle_id=battle.id,
                user_id=locked_user.id,
                username=locked_user.username,
                avatar_url=locked_user.avatar_url,
                is_bot=False,
                slot_index=0,
                ready=True,  # no Ready button: the battle starts as soon as every slot is taken
                paid=cost,
            )
        )
        dto = await _finish_request(battle, db, started=False)
        return {"battle": dto, "new_balance": locked_user.balance}


@router.post("/{battle_id}/join")
async def join_case_battle(
    battle_id: int,
    body: JoinRequest = Body(default_factory=JoinRequest),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not runtime_config.get("case_battles_enabled", True):
        raise HTTPException(status_code=503, detail="Case battles are temporarily disabled")
    if not body.confirm:
        raise HTTPException(status_code=400, detail="Please confirm your entry")
    async with action_lock(f"cbattle:{battle_id}"):
        battle = await _get_battle(db, battle_id, lock=True)
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started or closed")
        if _is_full(battle):
            raise HTTPException(status_code=400, detail="Battle is full")
        if any(p.user_id == user.id for p in battle.players):
            raise HTTPException(status_code=400, detail="You are already in this battle")

        slot = _pick_slot(battle, body.slot_index)
        locked_user = await _lock_user(db, user.id)
        if locked_user.balance < battle.cost_per_player:
            raise HTTPException(status_code=400, detail="Insufficient balance")

        _pay(db, locked_user, -battle.cost_per_player, "cbattle_join", battle.id)
        locked_user.xp += max(1, int(battle.cost_per_player / 10))
        battle.players.append(
            CaseBattlePlayer(
                user_id=locked_user.id,
                username=locked_user.username,
                avatar_url=locked_user.avatar_url,
                is_bot=False,
                slot_index=slot,
                ready=True,  # no Ready button: joining = ready
                paid=battle.cost_per_player,
            )
        )
        started = False
        if _ready_to_start(battle):
            started = await _start_battle(battle, db)
        dto = await _finish_request(battle, db, started=started)
        return {"battle": dto, "new_balance": locked_user.balance}


@router.post("/{battle_id}/leave")
async def leave_case_battle(
    battle_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with action_lock(f"cbattle:{battle_id}"):
        battle = await _get_battle(db, battle_id, lock=True)
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started or closed")
        me = next((p for p in battle.players if p.user_id == user.id), None)
        if not me:
            raise HTTPException(status_code=400, detail="You are not in this battle")
        if battle.creator_id == user.id:
            raise HTTPException(status_code=400, detail="The owner can only delete the battle")

        locked_user = await _lock_user(db, user.id)
        _pay(db, locked_user, me.paid, "cbattle_refund", battle.id)
        battle.players.remove(me)
        dto = await _finish_request(battle, db, started=False)
        return {"battle": dto, "new_balance": locked_user.balance}


@router.post("/{battle_id}/ready")
async def set_ready(
    battle_id: int,
    body: ReadyRequest = Body(default_factory=ReadyRequest),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with action_lock(f"cbattle:{battle_id}"):
        battle = await _get_battle(db, battle_id, lock=True)
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started or closed")
        me = next((p for p in battle.players if p.user_id == user.id), None)
        if not me:
            raise HTTPException(status_code=400, detail="You are not in this battle")
        me.ready = body.ready
        started = False
        if _ready_to_start(battle):
            started = await _start_battle(battle, db)
        dto = await _finish_request(battle, db, started=started)
        return {"battle": dto}


@router.post("/{battle_id}/bots")
async def add_bots(
    battle_id: int,
    body: BotsRequest = Body(default_factory=BotsRequest),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Owner only: put a bot into one slot (or fill every empty slot). `start=true` also marks the owner as ready."""
    async with action_lock(f"cbattle:{battle_id}"):
        battle = await _get_battle(db, battle_id, lock=True)
        if battle.creator_id != user.id:
            raise HTTPException(status_code=403, detail="Only the owner can add bots")
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started or closed")

        free = _free_slots(battle)
        if not free:
            raise HTTPException(status_code=400, detail="Battle is full")
        if body.fill or body.start:
            targets = free
        elif body.slot_index is not None:
            if body.slot_index not in free:
                raise HTTPException(status_code=400, detail="This slot is taken")
            targets = [body.slot_index]
        else:
            targets = [_pick_slot(battle, None)]

        used = {p.username for p in battle.players}
        pool = [n for n in CASUAL_BOT_NAMES if n not in used] or list(CASUAL_BOT_NAMES)
        for slot in targets:
            name = pool.pop(secrets.randbelow(len(pool))) if pool else f"bot{secrets.randbelow(900) + 100}"
            if not pool:
                pool = [n for n in CASUAL_BOT_NAMES if n != name]
            battle.players.append(
                CaseBattlePlayer(
                    user_id=None,
                    username=name,
                    avatar_url=_bot_avatar(name),
                    is_bot=True,
                    slot_index=slot,
                    ready=True,
                    paid=0.0,
                )
            )
        if body.start:
            me = next(p for p in battle.players if p.user_id == user.id)
            me.ready = True
        started = False
        if _ready_to_start(battle):
            started = await _start_battle(battle, db)
        dto = await _finish_request(battle, db, started=started)
        return {"battle": dto}


@router.delete("/{battle_id}/bots/{slot}")
async def remove_bot(
    battle_id: int,
    slot: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with action_lock(f"cbattle:{battle_id}"):
        battle = await _get_battle(db, battle_id, lock=True)
        if battle.creator_id != user.id:
            raise HTTPException(status_code=403, detail="Only the owner can remove bots")
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started or closed")
        bot = next((p for p in battle.players if p.is_bot and p.slot_index == slot), None)
        if not bot:
            raise HTTPException(status_code=404, detail="No bot in this slot")
        battle.players.remove(bot)
        dto = await _finish_request(battle, db, started=False)
        return {"battle": dto}


@router.delete("/{battle_id}")
async def delete_case_battle(
    battle_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Owner deletes a waiting battle; every player gets the entry fee back."""
    async with action_lock(f"cbattle:{battle_id}"):
        battle = await _get_battle(db, battle_id, lock=True)
        if battle.creator_id != user.id:
            raise HTTPException(status_code=403, detail="Only the owner can delete the battle")
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started or closed")
        await _cancel(battle, db)
        dto = await _finish_request(battle, db, started=False)
        locked_user = await _lock_user(db, user.id)
        return {"battle": dto, "new_balance": locked_user.balance}
