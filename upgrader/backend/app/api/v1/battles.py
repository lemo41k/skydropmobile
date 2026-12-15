import asyncio
import json
import logging
import secrets
import zlib
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.redis_client import action_lock
from app.core.runtime_settings import runtime_config
from app.db.models import Battle, BattleParticipant, ItemCatalog, Transaction, User, UserInventory
from app.db.session import AsyncSessionLocal, get_db, lock_for_update
from app.ws.manager import ws_manager

router = APIRouter(prefix="/battles", tags=["battles"])

CASUAL_BOT_NAMES = [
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

_OLD_STEAM_AVATAR = "https://avatars.steamstatic.com/b5bd56c1aa4644a474a2e4972be27ef9e82e517e_full.jpg"
def _bot_avatar(username: str) -> str:
    seed = quote(username)
    styles = [
        f"https://i.pravatar.cc/128?u={seed}",
        f"https://picsum.photos/seed/{seed}/128/128",
        f"https://robohash.org/{seed}?set=set4&size=128x128",
        f"https://robohash.org/{seed}?set=set1&size=128x128",
        f"https://robohash.org/{seed}?set=set2&size=128x128",
        f"https://api.dicebear.com/9.x/pixel-art/png?seed={seed}&size=128&backgroundColor=181a1f,1e222b",
        f"https://api.dicebear.com/9.x/lorelei/png?seed={seed}&size=128&backgroundColor=181a1f,22192b",
        f"https://api.dicebear.com/9.x/bottts/png?seed={seed}&size=128&backgroundColor=181a1f,141c24",
        f"https://api.dicebear.com/9.x/fun-emoji/png?seed={seed}&size=128",
        f"https://api.dicebear.com/9.x/notionists/png?seed={seed}&size=128&backgroundColor=e5e7eb,181a1f",
        f"https://api.dicebear.com/9.x/adventurer/png?seed={seed}&size=128&backgroundColor=181a1f,1e222b",
        f"https://api.dicebear.com/9.x/thumbs/png?seed={seed}&size=128",
    ]
    idx = zlib.crc32(username.encode("utf-8")) % len(styles)
    return styles[idx]


class CreateBattleRequest(BaseModel):
    max_players: int = Field(default=2, ge=2, le=4)
    entry_price: float = Field(default=5.0, ge=0.0, le=100000.0)
    inventory_item_ids: list[int] = Field(default_factory=list)
    target_item_id: int | None = None
    is_private: bool = False


class JoinBattleRequest(BaseModel):
    inventory_item_ids: list[int] = Field(default_factory=list)


def _battle_dto(b: Battle) -> dict:
    return {
        "id": b.id,
        "creator_id": b.creator_id,
        "max_players": b.max_players,
        "status": b.status,
        "entry_price": b.entry_price,
        "total_pot": b.total_pot,
        "pot_items": json.loads(b.pot_items_json or "[]"),
        "winner_slot": b.winner_slot,
        "winner_user_id": b.winner_user_id,
        "is_private": b.is_private,
        "participants": [
            {
                "slot_index": p.slot_index,
                "user_id": p.user_id,
                "username": p.username,
                "avatar_url": _bot_avatar(p.username)
                if (
                    p.is_bot
                    and (
                        not p.avatar_url
                        or p.avatar_url == _OLD_STEAM_AVATAR
                        or p.avatar_url.startswith("data:image/svg+xml")
                        or "api.dicebear.com/9.x/avataaars" in p.avatar_url
                    )
                )
                else p.avatar_url,
                "is_bot": p.is_bot,
                "roll_score": p.roll_score,
            }
            for p in b.participants
        ],
    }


async def _pick_skin_near(db: AsyncSession, target_price: float) -> ItemCatalog | None:
    if target_price <= 0:
        return None
    return (
        await db.execute(
            select(ItemCatalog)
            .where(
                ItemCatalog.item_type == "skin",
                ItemCatalog.is_active == True,
                ItemCatalog.price_coins > 0,
                ItemCatalog.price_coins <= target_price * 1.05,
            )
            .order_by(asc(func.abs(ItemCatalog.price_coins - target_price)))
            .limit(1)
        )
    ).scalar_one_or_none()


async def _resolve_battle(battle: Battle, db: AsyncSession) -> None:
    best_p = None
    for p in battle.participants:
        score = round(secrets.randbelow(10000) / 100.0, 2)
        p.roll_score = score
        if best_p is None or score < (best_p.roll_score or 100.0):
            best_p = p

    battle.status = "live"
    pot_items: list[dict] = json.loads(battle.pot_items_json or "[]")

    if best_p:
        battle.winner_slot = best_p.slot_index
        battle.winner_user_id = best_p.user_id

        # If cash was used without skins, convert remaining pot value into a real skin
        items_sum = sum(float(it.get("price_coins", 0.0)) for it in pot_items)
        cash_remainder = round(battle.total_pot - items_sum, 2)
        if cash_remainder >= 0.5:
            bonus_skin = await _pick_skin_near(db, cash_remainder)
            if bonus_skin:
                pot_items.append(
                    {
                        "id": bonus_skin.id,
                        "name": bonus_skin.name,
                        "image_url": bonus_skin.image_url,
                        "rarity_color": bonus_skin.rarity_color or "#4b69ff",
                        "price_coins": bonus_skin.price_coins,
                    }
                )
                battle.pot_items_json = json.dumps(pot_items)
                cash_remainder = round(cash_remainder - bonus_skin.price_coins, 2)

        if best_p.user_id and not best_p.is_bot:
            winner = (await db.execute(lock_for_update(select(User).where(User.id == best_p.user_id)))).scalar_one_or_none()
            if winner:
                # Award all pot skins to winner's inventory
                for it in pot_items:
                    db.add(
                        UserInventory(
                            user_id=winner.id,
                            item_id=int(it["id"]),
                            acquired_price=float(it.get("price_coins", 0.0)),
                            source="battle",
                            status="available",
                        )
                    )
                # Credit any tiny leftover cents to balance
                if cash_remainder > 0.01:
                    before = winner.balance
                    winner.balance = round(winner.balance + cash_remainder, 2)
                    db.add(
                        Transaction(
                            user_id=winner.id,
                            tx_type="battle_win",
                            amount=cash_remainder,
                            balance_before=before,
                            balance_after=winner.balance,
                            reference_id=str(battle.id),
                        )
                    )

        if pot_items:
            top_item = max(pot_items, key=lambda x: float(x.get("price_coins", 0.0)))
            await ws_manager.publish_drop(
                {
                    "id": f"btl-{battle.id}",
                    "username": best_p.username,
                    "mode": "battle",
                    "item": {
                        "id": top_item["id"],
                        "name": top_item["name"],
                        "image_url": top_item["image_url"],
                        "rarity_color": top_item.get("rarity_color", "#eb4b4b"),
                        "price_coins": top_item["price_coins"],
                        "wear": None,
                    },
                }
            )


@router.get("")
async def list_battles(
    price_from: float | None = Query(default=None, ge=0),
    price_to: float | None = Query(default=None, ge=0),
    players: int | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    def _apply_filters(stmt):
        if price_from is not None:
            stmt = stmt.where(Battle.entry_price >= price_from)
        if price_to is not None:
            stmt = stmt.where(Battle.entry_price <= price_to)
        if players is not None:
            stmt = stmt.where(Battle.max_players == players)
        return stmt

    waiting_stmt = _apply_filters(
        select(Battle)
        .where(Battle.is_private == False, Battle.status == "waiting")
        .order_by(desc(Battle.id))
        .limit(20)
    )
    two_min_ago = datetime.now(timezone.utc) - timedelta(minutes=2)
    live_stmt = _apply_filters(
        select(Battle)
        .where(
            Battle.is_private == False,
            Battle.status == "live",
            Battle.created_at >= two_min_ago,
        )
        .order_by(desc(Battle.id))
        .limit(3)
    )

    waiting_battles = (await db.execute(waiting_stmt)).scalars().all()
    live_battles = (await db.execute(live_stmt)).scalars().all()
    return {"battles": [_battle_dto(b) for b in [*waiting_battles, *live_battles]]}


@router.get("/mine")
async def my_battles(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Waiting battles the current player sits in - lets the owner come back to a lobby after leaving the page."""
    rows = (
        await db.execute(
            select(Battle)
            .join(BattleParticipant, BattleParticipant.battle_id == Battle.id)
            .where(BattleParticipant.user_id == user.id, Battle.status == "waiting")
            .order_by(desc(Battle.id))
            .limit(5)
        )
    ).scalars().all()
    return {"battles": [_battle_dto(b) for b in rows]}


@router.get("/history")
async def my_battle_history(
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Every skin duel the player took part in, newest first. The duel number is what support asks for."""
    rows = (
        await db.execute(
            select(Battle)
            .join(BattleParticipant, BattleParticipant.battle_id == Battle.id)
            .where(BattleParticipant.user_id == user.id)
            .order_by(desc(Battle.id))
            .limit(limit)
        )
    ).scalars().all()
    out = []
    for b in rows:
        created = b.created_at
        if created is not None and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        out.append(
            {
                "kind": "duel",
                "id": b.id,
                "status": b.status,
                "max_players": b.max_players,
                "entry_price": round(b.entry_price, 2),
                "total_pot": round(b.total_pot, 2),
                "won": b.winner_user_id == user.id,
                "players": [p.username for p in b.participants],
                "created_at": int(created.timestamp() * 1000) if created else None,
            }
        )
    return {"battles": out}


@router.get("/{battle_id}")
async def get_battle(battle_id: int, db: AsyncSession = Depends(get_db)):
    battle = (await db.execute(select(Battle).where(Battle.id == battle_id))).scalar_one_or_none()
    if not battle:
        raise HTTPException(status_code=404, detail="Battle not found")
    return {"battle": _battle_dto(battle)}


@router.post("")
async def create_battle(
    body: CreateBattleRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not runtime_config.get("battles_enabled", True):
        raise HTTPException(status_code=503, detail="Battles are temporarily disabled")
    async with action_lock(f"battle-create:{user.id}"):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()

        staked_rows: list[UserInventory] = []
        pot_items: list[dict] = []
        items_value = 0.0

        if body.inventory_item_ids:
            unique_ids = list(dict.fromkeys(body.inventory_item_ids))
            staked_rows = (
                await db.execute(
                    lock_for_update(
                        select(UserInventory).where(
                            UserInventory.id.in_(unique_ids),
                            UserInventory.user_id == locked_user.id,
                            UserInventory.status == "available",
                        ),
                        of=UserInventory,
                    )
                )
            ).scalars().all()
            if len(staked_rows) != len(unique_ids):
                raise HTTPException(status_code=400, detail="One or more selected items are unavailable")
            for r in staked_rows:
                r.status = "in_battle"
                val = round(r.item.price_coins or r.acquired_price, 2)
                items_value += val
                pot_items.append(
                    {
                        "id": r.item.id,
                        "name": r.item.name,
                        "image_url": r.item.image_url,
                        "rarity_color": r.item.rarity_color or "#4b69ff",
                        "price_coins": val,
                    }
                )

        entry_price = round(items_value, 2) if staked_rows else round(body.entry_price, 2)
        if entry_price < 0.5:
            raise HTTPException(status_code=400, detail="Minimum entry is 0.50")

        if not staked_rows:
            if locked_user.balance < entry_price:
                raise HTTPException(status_code=400, detail="Insufficient balance")
            before = locked_user.balance
            locked_user.balance = round(locked_user.balance - entry_price, 2)
            db.add(
                Transaction(
                    user_id=locked_user.id,
                    tx_type="battle_join",
                    amount=-entry_price,
                    balance_before=before,
                    balance_after=locked_user.balance,
                )
            )
            skin = await _pick_skin_near(db, entry_price)
            if skin:
                pot_items.append(
                    {
                        "id": skin.id,
                        "name": skin.name,
                        "image_url": skin.image_url,
                        "rarity_color": skin.rarity_color or "#4b69ff",
                        "price_coins": skin.price_coins,
                    }
                )

        locked_user.xp += max(1, int(entry_price * 2))
        total_pot = round(entry_price * body.max_players, 2)

        battle = Battle(
            creator_id=locked_user.id,
            max_players=body.max_players,
            status="waiting",
            entry_price=entry_price,
            total_pot=total_pot,
            pot_items_json=json.dumps(pot_items),
            is_private=body.is_private,
        )
        db.add(battle)
        await db.flush()

        db.add(
            BattleParticipant(
                battle_id=battle.id,
                user_id=locked_user.id,
                username=locked_user.username,
                avatar_url=locked_user.avatar_url,
                is_bot=False,
                slot_index=0,
                paid_cash=0.0 if staked_rows else entry_price,
                staked_json=json.dumps([r.id for r in staked_rows]),
            )
        )
        await db.commit()
        await db.refresh(battle)

        dto = _battle_dto(battle)
        await ws_manager.broadcast({"type": "battle_update", "battle": dto})
        return {"battle": dto, "new_balance": locked_user.balance}


@router.post("/{battle_id}/join")
async def join_battle(
    battle_id: int,
    body: JoinBattleRequest = Body(default_factory=JoinBattleRequest),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with action_lock(f"battle:{battle_id}"):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()
        battle = (
            await db.execute(lock_for_update(select(Battle).where(Battle.id == battle_id)))
        ).scalar_one_or_none()
        if not battle:
            raise HTTPException(status_code=404, detail="Battle not found")
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started")
        if len(battle.participants) >= battle.max_players:
            raise HTTPException(status_code=400, detail="Battle is full")
        if any(p.user_id == locked_user.id for p in battle.participants):
            raise HTTPException(status_code=400, detail="Already in this battle")

        pot_items: list[dict] = json.loads(battle.pot_items_json or "[]")
        items_value = 0.0
        staked_ids: list[int] = []
        if body.inventory_item_ids:
            unique_ids = list(dict.fromkeys(body.inventory_item_ids))
            staked_rows = (
                await db.execute(
                    lock_for_update(
                        select(UserInventory).where(
                            UserInventory.id.in_(unique_ids),
                            UserInventory.user_id == locked_user.id,
                            UserInventory.status == "available",
                        ),
                        of=UserInventory,
                    )
                )
            ).scalars().all()
            if len(staked_rows) != len(unique_ids):
                raise HTTPException(status_code=400, detail="One or more selected items are unavailable")
            for r in staked_rows:
                r.status = "in_battle"
                staked_ids.append(r.id)
                val = round(r.item.price_coins or r.acquired_price, 2)
                items_value += val
                pot_items.append(
                    {
                        "id": r.item.id,
                        "name": r.item.name,
                        "image_url": r.item.image_url,
                        "rarity_color": r.item.rarity_color or "#4b69ff",
                        "price_coins": val,
                    }
                )

        cash_needed = max(0.0, round(battle.entry_price - items_value, 2))
        if locked_user.balance < cash_needed:
            raise HTTPException(status_code=400, detail="Insufficient balance")

        if cash_needed > 0:
            before = locked_user.balance
            locked_user.balance = round(locked_user.balance - cash_needed, 2)
            db.add(
                Transaction(
                    user_id=locked_user.id,
                    tx_type="battle_join",
                    amount=-cash_needed,
                    balance_before=before,
                    balance_after=locked_user.balance,
                    reference_id=str(battle.id),
                )
            )
            if not body.inventory_item_ids:
                skin = await _pick_skin_near(db, cash_needed)
                if skin:
                    pot_items.append(
                        {
                            "id": skin.id,
                            "name": skin.name,
                            "image_url": skin.image_url,
                            "rarity_color": skin.rarity_color or "#4b69ff",
                            "price_coins": skin.price_coins,
                        }
                    )

        if items_value > battle.entry_price:
            battle.total_pot = round(battle.total_pot + (items_value - battle.entry_price), 2)

        battle.pot_items_json = json.dumps(pot_items)
        locked_user.xp += max(1, int(battle.entry_price * 2))

        slot_idx = len(battle.participants)
        p = BattleParticipant(
            battle_id=battle.id,
            user_id=locked_user.id,
            username=locked_user.username,
            avatar_url=locked_user.avatar_url,
            is_bot=False,
            slot_index=slot_idx,
            paid_cash=cash_needed,
            staked_json=json.dumps(staked_ids),
        )
        db.add(p)
        battle.participants.append(p)

        if len(battle.participants) >= battle.max_players:
            await _resolve_battle(battle, db)

        await db.commit()
        await db.refresh(battle)
        dto = _battle_dto(battle)
        await ws_manager.broadcast({"type": "battle_update", "battle": dto})
        return {"battle": dto, "new_balance": locked_user.balance}


@router.delete("/{battle_id}")
async def delete_battle(
    battle_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Owner deletes a battle that has not started: every human gets their cash and staked skins back."""
    async with action_lock(f"battle:{battle_id}"):
        battle = (
            await db.execute(lock_for_update(select(Battle).where(Battle.id == battle_id)))
        ).scalar_one_or_none()
        if not battle:
            raise HTTPException(status_code=404, detail="Battle not found")
        if battle.creator_id != user.id:
            raise HTTPException(status_code=403, detail="Only the battle owner can delete it")
        if battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle already started")

        new_balance: float | None = None
        for p in battle.participants:
            if p.is_bot or not p.user_id:
                continue
            u = (await db.execute(lock_for_update(select(User).where(User.id == p.user_id)))).scalar_one()
            staked = json.loads(p.staked_json or "[]")
            cash = round(p.paid_cash or 0.0, 2)
            if cash <= 0 and not staked:
                cash = round(battle.entry_price, 2)  # battle created before refunds were tracked: assume cash entry
            if staked:
                rows = (
                    await db.execute(
                        lock_for_update(
                            select(UserInventory).where(
                                UserInventory.id.in_(staked),
                                UserInventory.user_id == u.id,
                                UserInventory.status == "in_battle",
                            ),
                            of=UserInventory,
                        )
                    )
                ).scalars().all()
                for r in rows:
                    r.status = "available"
            if cash > 0:
                before = u.balance
                u.balance = round(u.balance + cash, 2)
                db.add(
                    Transaction(
                        user_id=u.id,
                        tx_type="battle_refund",
                        amount=cash,
                        balance_before=before,
                        balance_after=u.balance,
                        reference_id=str(battle.id),
                    )
                )
            if u.id == user.id:
                new_balance = u.balance

        battle.status = "cancelled"
        await db.commit()
        await db.refresh(battle)
        dto = _battle_dto(battle)
        await ws_manager.broadcast({"type": "battle_update", "battle": dto})
        return {"battle": dto, "new_balance": new_balance}


@router.post("/{battle_id}/join-bot")
async def join_battle_with_bot(
    battle_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Fill remaining slots with bots (each bot stakes a real skin near entry_price) and resolve."""
    async with action_lock(f"battle:{battle_id}"):
        battle = (
            await db.execute(lock_for_update(select(Battle).where(Battle.id == battle_id)))
        ).scalar_one_or_none()
        if not battle or battle.status != "waiting":
            raise HTTPException(status_code=400, detail="Battle not available")
        if battle.creator_id != user.id:
            raise HTTPException(status_code=403, detail="Only the battle owner can add bots")

        pot_items: list[dict] = json.loads(battle.pot_items_json or "[]")
        used_names = {p.username for p in battle.participants}
        available_names = [n for n in CASUAL_BOT_NAMES if n not in used_names] or CASUAL_BOT_NAMES
        while len(battle.participants) < battle.max_players:
            idx = len(battle.participants)
            bot_skin = await _pick_skin_near(db, battle.entry_price)
            if bot_skin:
                pot_items.append(
                    {
                        "id": bot_skin.id,
                        "name": bot_skin.name,
                        "image_url": bot_skin.image_url,
                        "rarity_color": bot_skin.rarity_color or "#4b69ff",
                        "price_coins": bot_skin.price_coins,
                    }
                )
            chosen_name = available_names[secrets.randbelow(len(available_names))]
            available_names = [n for n in available_names if n != chosen_name] or CASUAL_BOT_NAMES
            p = BattleParticipant(
                battle_id=battle.id,
                user_id=None,
                username=chosen_name,
                avatar_url=_bot_avatar(chosen_name),
                is_bot=True,
                slot_index=idx,
            )
            db.add(p)
            battle.participants.append(p)

        battle.pot_items_json = json.dumps(pot_items)
        await _resolve_battle(battle, db)
        await db.commit()
        await db.refresh(battle)
        dto = _battle_dto(battle)
        await ws_manager.broadcast({"type": "battle_update", "battle": dto})
        return {"battle": dto}


async def _get_or_create_sim_host(db: AsyncSession) -> User:
    host = (
        await db.execute(select(User).where(User.steam_id == "bot_lobby_host"))
    ).scalar_one_or_none()
    if host:
        return host
    host = User(
        steam_id="bot_lobby_host",
        username="lobby_host",
        avatar_url=_bot_avatar("lobby_host"),
        balance=0.0,
    )
    db.add(host)
    await db.flush()
    return host


async def simulated_battles_loop() -> None:
    """Periodically creates and resolves bot battles to keep the lobby lively."""
    await asyncio.sleep(3)
    while True:
        try:
            if not runtime_config.get("sim_battles_enabled", True):
                await asyncio.sleep(5)
                continue
            resolve_sec = max(4.0, float(runtime_config.get("sim_battles_resolve_sec", 14.0)))
            min_open = max(0, int(runtime_config.get("sim_battles_min_open", 2)))
            min_p = max(0.5, float(runtime_config.get("sim_battles_min_price", 4.0)))
            max_p_val = max(min_p, float(runtime_config.get("sim_battles_max_price", 65.0)))

            async with AsyncSessionLocal() as db:
                now = datetime.now(timezone.utc)
                waiting = (
                    await db.execute(
                        select(Battle)
                        .where(Battle.is_private == False, Battle.status == "waiting")
                        .order_by(asc(Battle.id))
                    )
                ).scalars().all()

                # Resolve bot-only waiting battles older than resolve_sec
                for b in waiting:
                    # SQLite returns naive datetimes even for DateTime(timezone=True): treat them as UTC
                    created = b.created_at
                    if created is not None and created.tzinfo is None:
                        created = created.replace(tzinfo=timezone.utc)
                    age_s = (now - created).total_seconds() if created else resolve_sec
                    all_bots = len(b.participants) > 0 and all(p.is_bot for p in b.participants)
                    if all_bots and age_s >= resolve_sec:
                        pot_items: list[dict] = json.loads(b.pot_items_json or "[]")
                        used_names = {p.username for p in b.participants}
                        pool = [n for n in CASUAL_BOT_NAMES if n not in used_names] or CASUAL_BOT_NAMES
                        while len(b.participants) < b.max_players:
                            idx = len(b.participants)
                            bot_skin = await _pick_skin_near(db, b.entry_price)
                            if bot_skin:
                                pot_items.append(
                                    {
                                        "id": bot_skin.id,
                                        "name": bot_skin.name,
                                        "image_url": bot_skin.image_url,
                                        "rarity_color": bot_skin.rarity_color or "#4b69ff",
                                        "price_coins": bot_skin.price_coins,
                                    }
                                )
                            name = pool[secrets.randbelow(len(pool))]
                            pool = [n for n in pool if n != name] or CASUAL_BOT_NAMES
                            p = BattleParticipant(
                                battle_id=b.id,
                                user_id=None,
                                username=name,
                                avatar_url=_bot_avatar(name),
                                is_bot=True,
                                slot_index=idx,
                            )
                            db.add(p)
                            b.participants.append(p)
                        b.pot_items_json = json.dumps(pot_items)
                        await _resolve_battle(b, db)
                        await db.commit()
                        await db.refresh(b)
                        await ws_manager.broadcast({"type": "battle_update", "battle": _battle_dto(b)})

                # Keep 1-2 open simulated battles in lobby
                open_count = (
                    await db.execute(
                        select(func.count(Battle.id)).where(
                            Battle.is_private == False, Battle.status == "waiting"
                        )
                    )
                ).scalar_one()

                if open_count < min_open:
                    host = await _get_or_create_sim_host(db)
                    skin = (
                        await db.execute(
                            select(ItemCatalog)
                            .where(
                                ItemCatalog.item_type == "skin",
                                ItemCatalog.is_active == True,
                                ItemCatalog.price_coins >= min_p,
                                ItemCatalog.price_coins <= max_p_val,
                            )
                            .order_by(func.random())
                            .limit(1)
                        )
                    ).scalar_one_or_none()
                    if skin:
                        max_p = 2 if secrets.randbelow(3) != 0 else 3
                        entry = round(skin.price_coins, 2)
                        pot = [
                            {
                                "id": skin.id,
                                "name": skin.name,
                                "image_url": skin.image_url,
                                "rarity_color": skin.rarity_color or "#4b69ff",
                                "price_coins": skin.price_coins,
                            }
                        ]
                        new_b = Battle(
                            creator_id=host.id,
                            max_players=max_p,
                            status="waiting",
                            entry_price=entry,
                            total_pot=round(entry * max_p, 2),
                            pot_items_json=json.dumps(pot),
                            is_private=False,
                        )
                        db.add(new_b)
                        await db.flush()
                        creator_name = CASUAL_BOT_NAMES[secrets.randbelow(len(CASUAL_BOT_NAMES))]
                        db.add(
                            BattleParticipant(
                                battle_id=new_b.id,
                                user_id=None,
                                username=creator_name,
                                avatar_url=_bot_avatar(creator_name),
                                is_bot=True,
                                slot_index=0,
                            )
                        )
                        await db.commit()
                        await db.refresh(new_b)
                        await ws_manager.broadcast({"type": "battle_update", "battle": _battle_dto(new_b)})
        except asyncio.CancelledError:
            break
        except Exception:
            logging.exception("simulated_battles_loop error")
        await asyncio.sleep(8 + secrets.randbelow(7))
