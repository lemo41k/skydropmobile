import json
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_owner
from app.core.config import settings
from app.core.redis_client import get_redis
from app.core.runtime_settings import runtime_config, update_runtime_settings
from app.api.v1.case_battles import _battle_dto as _cb_dto, _cancel as _cb_cancel, _effective_status as _cb_status
from app.db.case_battle_models import CaseBattle, CaseBattlePlayer
from app.db.models import (
    AdminAuditLog,
    Battle,
    ItemCatalog,
    PromoCode,
    Transaction,
    UpgradeHistory,
    User,
    UserInventory,
)
from app.db.session import get_db, lock_for_update
from app.services.price_sync import sync_prices_once
from app.ws.manager import ws_manager

router = APIRouter(
    prefix=settings.OPS_API_PREFIX,
    tags=["ops"],
    dependencies=[Depends(require_owner)],
)


class SettingsPatch(BaseModel):
    house_edge: float | None = Field(default=None, ge=0.0, le=0.35)
    min_chance: float | None = Field(default=None, ge=0.1, le=50.0)
    max_chance: float | None = Field(default=None, ge=10.0, le=95.0)
    rakeback_percent: float | None = Field(default=None, ge=0.0, le=0.50)
    referral_percent: float | None = Field(default=None, ge=0.0, le=0.30)
    referral_signup_bonus: float | None = Field(default=None, ge=0.0, le=100.0)
    live_feed_enabled: bool | None = None
    live_feed_interval: float | None = Field(default=None, ge=0.5, le=60.0)
    live_feed_visible: bool | None = None
    live_feed_rows: int | None = Field(default=None, ge=3, le=12)
    live_feed_show_real: bool | None = None
    live_feed_real_min_price: float | None = Field(default=None, ge=0.0, le=100000.0)
    live_feed_min_price: float | None = Field(default=None, ge=0.0, le=100000.0)
    live_feed_big_min_price: float | None = Field(default=None, ge=0.0, le=100000.0)
    live_feed_big_share: float | None = Field(default=None, ge=0.0, le=1.0)
    online_visible: bool | None = None
    online_base: int | None = Field(default=None, ge=0, le=1000000)
    online_jitter: int | None = Field(default=None, ge=0, le=5000)
    sim_battles_enabled: bool | None = None
    sim_battles_min_open: int | None = Field(default=None, ge=0, le=10)
    sim_battles_min_price: float | None = Field(default=None, ge=0.5, le=5000.0)
    sim_battles_max_price: float | None = Field(default=None, ge=1.0, le=10000.0)
    sim_battles_resolve_sec: float | None = Field(default=None, ge=4.0, le=300.0)
    battles_enabled: bool | None = None
    case_battles_enabled: bool | None = None
    cases_enabled: bool | None = None
    star_drop_chance: float | None = Field(default=None, ge=0.0, le=1.0)
    battle_star_chance: float | None = Field(default=None, ge=0.0, le=1.0)
    maintenance_mode: bool | None = None
    announcement_text: str | None = Field(default=None, max_length=300)


class ItemPatch(BaseModel):
    is_active: bool | None = None
    price_coins: float | None = Field(default=None, gt=0)
    price_locked: bool | None = None


class BulkPriceAdjust(BaseModel):
    percent: float = Field(ge=-80.0, le=300.0)
    q: str | None = None


class BalanceAdjust(BaseModel):
    delta: float
    reason: str = Field(min_length=2, max_length=120)


class BanToggle(BaseModel):
    is_banned: bool


class RoleUpdate(BaseModel):
    role: str = Field(pattern="^(user|moderator|owner)$")


class GiveItemRequest(BaseModel):
    item_id: int


class CreatePromoRequest(BaseModel):
    code: str = Field(min_length=2, max_length=32)
    promo_type: str = Field(pattern="^(balance|deposit_bonus)$")
    value: float = Field(gt=0, le=10000)
    max_uses: int = Field(default=100, ge=1, le=100000)


async def _log(
    db: AsyncSession, admin: User, action: str, target: str, details: str
) -> None:
    db.add(
        AdminAuditLog(
            admin_steam_id=admin.steam_id,
            action=action,
            target=target,
            details=details,
        )
    )


async def _invalidate_catalog_cache() -> None:
    redis = get_redis()
    if redis is not None:
        try:
            keys = [k async for k in redis.scan_iter(match="catalog:*", count=500)]
            if keys:
                await redis.delete(*keys)
        except Exception:
            pass


@router.get("/stats")
async def get_ops_stats(
    days: int = Query(default=0, ge=0, le=365),
    db: AsyncSession = Depends(get_db),
):
    since = (
        datetime.now(timezone.utc) - timedelta(days=days) if days > 0 else None
    )

    users_count = (
        await db.execute(
            select(func.count(User.id)).where(User.steam_id != "bot_lobby_host")
        )
    ).scalar_one()

    upg_filter = [UpgradeHistory.created_at >= since] if since else []
    btl_filter = [Battle.created_at >= since] if since else []

    upgrades_count = (
        await db.execute(select(func.count(UpgradeHistory.id)).where(*upg_filter))
    ).scalar_one()
    battles_count = (
        await db.execute(select(func.count(Battle.id)).where(*btl_filter))
    ).scalar_one()

    total_wagered = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(UpgradeHistory.total_stake), 0.0)).where(
                    *upg_filter
                )
            )
        ).scalar_one()
    )
    total_payout = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(ItemCatalog.price_coins), 0.0))
                .select_from(UpgradeHistory)
                .join(ItemCatalog, UpgradeHistory.target_item_id == ItemCatalog.id)
                .where(UpgradeHistory.is_win == True, *upg_filter)
            )
        ).scalar_one()
    )
    battle_volume = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(Battle.total_pot), 0.0)).where(*btl_filter)
            )
        ).scalar_one()
    )
    # ---- cases: money spent on openings vs the value of the skins that dropped
    tx_filter = [Transaction.created_at >= since] if since else []
    inv_filter = [UserInventory.created_at >= since] if since else []
    cases_opened = (
        await db.execute(
            select(func.count(Transaction.id)).where(Transaction.tx_type == "pack_buy", *tx_filter)
        )
    ).scalar_one()
    cases_wagered = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(-Transaction.amount), 0.0)).where(
                    Transaction.tx_type == "pack_buy", *tx_filter
                )
            )
        ).scalar_one()
    )
    cases_payout = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(UserInventory.acquired_price), 0.0)).where(
                    UserInventory.source.in_(["pack", "pack_star"]), *inv_filter
                )
            )
        ).scalar_one()
    )
    star_drops = (
        await db.execute(
            select(func.count(UserInventory.id)).where(UserInventory.source == "pack_star", *inv_filter)
        )
    ).scalar_one()

    # ---- case battles
    cb_filter = [CaseBattle.created_at >= since] if since else []
    cb_started = (
        await db.execute(
            select(func.count(CaseBattle.id)).where(CaseBattle.status == "live", *cb_filter)
        )
    ).scalar_one()
    cb_waiting = (
        await db.execute(select(func.count(CaseBattle.id)).where(CaseBattle.status == "waiting"))
    ).scalar_one()
    cb_volume = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(CaseBattlePlayer.paid), 0.0))
                .select_from(CaseBattlePlayer)
                .join(CaseBattle, CaseBattle.id == CaseBattlePlayer.battle_id)
                .where(CaseBattle.status == "live", CaseBattlePlayer.is_bot == False, *cb_filter)  # noqa: E712
            )
        ).scalar_one()
    )
    cb_payout = 0.0
    recent_cb = (
        await db.execute(
            select(CaseBattle).where(CaseBattle.status == "live", *cb_filter).order_by(desc(CaseBattle.id)).limit(3000)
        )
    ).scalars().all()
    for cb in recent_cb:
        human_slots = {str(p.slot_index) for p in cb.players if p.user_id and not p.is_bot}
        try:
            prizes = json.loads(cb.prizes_json or "{}")
        except ValueError:
            continue
        for slot, items in prizes.items():
            if slot in human_slots:
                cb_payout += sum(float(it.get("price_coins", 0)) for it in items)

    ggr = round(total_wagered - total_payout, 2)
    actual_rtp = (
        round((total_payout / total_wagered) * 100.0, 2) if total_wagered > 0 else 0.0
    )

    top_wins = (
        await db.execute(
            select(UpgradeHistory)
            .where(UpgradeHistory.is_win == True, *upg_filter)
            .order_by(desc(UpgradeHistory.id))
            .limit(10)
        )
    ).scalars().all()

    return {
        "online": ws_manager.online_count,
        "users_count": users_count,
        "upgrades_count": upgrades_count,
        "battles_count": battles_count,
        "battle_volume": round(battle_volume, 2),
        "total_wagered": round(total_wagered, 2),
        "total_payout": round(total_payout, 2),
        "ggr": ggr,
        "actual_rtp": actual_rtp,
        "cases_opened": cases_opened,
        "cases_wagered": round(cases_wagered, 2),
        "cases_payout": round(cases_payout, 2),
        "cases_ggr": round(cases_wagered - cases_payout, 2),
        "star_drops": star_drops,
        "case_battles_started": cb_started,
        "case_battles_waiting": cb_waiting,
        "case_battle_volume": round(cb_volume, 2),
        "case_battle_payout": round(cb_payout, 2),
        "case_battle_ggr": round(cb_volume - cb_payout, 2),
        "recent_wins": [
            {
                "id": w.id,
                "user_id": w.user_id,
                "stake": w.total_stake,
                "chance": w.win_chance,
                "target_name": w.target_item.name,
                "target_price": w.target_item.price_coins,
                "created_at": w.created_at.isoformat(),
            }
            for w in top_wins
        ],
    }


@router.get("/settings")
async def get_ops_settings():
    return dict(runtime_config)


@router.patch("/settings")
async def patch_ops_settings(
    body: SettingsPatch,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    patch = body.model_dump(exclude_none=True)
    updated = await update_runtime_settings(db, patch)
    await _log(db, admin, "update_settings", "system_settings", str(patch))
    await db.commit()
    return updated


@router.get("/items")
async def list_ops_items(
    q: str | None = Query(default=None),
    only_disabled: bool = Query(default=False),
    only_locked: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(ItemCatalog)
    if q:
        stmt = stmt.where(ItemCatalog.market_hash_name.ilike(f"%{q.strip()}%"))
    if only_disabled:
        stmt = stmt.where(ItemCatalog.is_active == False)
    if only_locked:
        stmt = stmt.where(ItemCatalog.price_locked == True)

    total = (
        await db.execute(select(func.count()).select_from(stmt.subquery()))
    ).scalar_one()
    items = (
        await db.execute(
            stmt.order_by(desc(ItemCatalog.price_coins))
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).scalars().all()
    return {
        "total": total,
        "page": page,
        "limit": limit,
        "items": [
            {
                "id": it.id,
                "name": it.name,
                "item_type": it.item_type,
                "price_coins": it.price_coins,
                "is_active": it.is_active,
                "price_locked": it.price_locked,
                "image_url": it.image_url,
            }
            for it in items
        ],
    }


@router.patch("/items/{item_id}")
async def patch_ops_item(
    item_id: int,
    body: ItemPatch,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    item = (
        await db.execute(select(ItemCatalog).where(ItemCatalog.id == item_id))
    ).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    patch = body.model_dump(exclude_none=True)
    for k, v in patch.items():
        setattr(item, k, v)
    await _log(db, admin, "update_item", item.market_hash_name, str(patch))
    await db.commit()
    await _invalidate_catalog_cache()
    return {
        "id": item.id,
        "price_coins": item.price_coins,
        "is_active": item.is_active,
        "price_locked": item.price_locked,
    }


@router.post("/items/bulk-adjust")
async def bulk_adjust_prices(
    body: BulkPriceAdjust,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    factor = 1.0 + body.percent / 100.0
    stmt = select(ItemCatalog).where(ItemCatalog.price_locked == False)
    if body.q and body.q.strip():
        stmt = stmt.where(ItemCatalog.market_hash_name.ilike(f"%{body.q.strip()}%"))
    items = (await db.execute(stmt)).scalars().all()
    for it in items:
        it.price_coins = max(0.05, round(it.price_coins * factor, 2))
    await _log(
        db,
        admin,
        "bulk_price_adjust",
        body.q or "all_unlocked",
        f"percent={body.percent}%, count={len(items)}",
    )
    await db.commit()
    await _invalidate_catalog_cache()
    return {"updated": len(items)}


@router.post("/sync-prices")
async def trigger_price_sync(
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    count = await sync_prices_once()
    await _log(db, admin, "sync_prices", "items_catalog", f"updated={count}")
    await db.commit()
    await _invalidate_catalog_cache()
    return {"updated": count}


@router.get("/users")
async def list_ops_users(
    q: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User).where(User.steam_id != "bot_lobby_host")
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where((User.username.ilike(like)) | (User.steam_id.ilike(like)))
    total = (
        await db.execute(select(func.count()).select_from(stmt.subquery()))
    ).scalar_one()
    users = (
        await db.execute(
            stmt.order_by(desc(User.id)).offset((page - 1) * limit).limit(limit)
        )
    ).scalars().all()
    return {
        "total": total,
        "page": page,
        "limit": limit,
        "users": [
            {
                "id": u.id,
                "steam_id": u.steam_id,
                "username": u.username,
                "avatar_url": u.avatar_url,
                "balance": round(u.balance, 2),
                "xp": u.xp,
                "role": u.role,
                "is_banned": u.is_banned,
                "trade_url": u.trade_url,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            for u in users
        ],
    }


@router.get("/users/{user_id}/details")
async def get_user_details(user_id: int, db: AsyncSession = Depends(get_db)):
    u = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")

    inv_rows = (
        await db.execute(
            select(UserInventory)
            .where(UserInventory.user_id == u.id, UserInventory.status == "available")
            .order_by(desc(UserInventory.id))
            .limit(40)
        )
    ).scalars().all()

    upgrades = (
        await db.execute(
            select(UpgradeHistory)
            .where(UpgradeHistory.user_id == u.id)
            .order_by(desc(UpgradeHistory.id))
            .limit(15)
        )
    ).scalars().all()

    txs = (
        await db.execute(
            select(Transaction)
            .where(Transaction.user_id == u.id)
            .order_by(desc(Transaction.id))
            .limit(15)
        )
    ).scalars().all()

    ref_count = (
        await db.execute(select(func.count(User.id)).where(User.referred_by_id == u.id))
    ).scalar_one()

    return {
        "user": {
            "id": u.id,
            "steam_id": u.steam_id,
            "username": u.username,
            "avatar_url": u.avatar_url,
            "balance": round(u.balance, 2),
            "xp": u.xp,
            "role": u.role,
            "is_banned": u.is_banned,
            "trade_url": u.trade_url,
            "referral_code": u.referral_code,
            "referral_earnings": round(u.referral_earnings, 2),
            "referrals_count": ref_count,
            "pending_deposit_bonus_pct": u.pending_deposit_bonus_pct,
        },
        "inventory": [
            {
                "inventory_id": inv.id,
                "item_id": inv.item_id,
                "name": inv.item.name,
                "price_coins": inv.item.price_coins,
                "image_url": inv.item.image_url,
                "source": inv.source,
            }
            for inv in inv_rows
        ],
        "upgrades": [
            {
                "id": up.id,
                "target_name": up.target_item.name,
                "target_price": up.target_item.price_coins,
                "stake": up.total_stake,
                "chance": up.win_chance,
                "is_win": up.is_win,
                "created_at": up.created_at.isoformat(),
            }
            for up in upgrades
        ],
        "transactions": [
            {
                "id": t.id,
                "tx_type": t.tx_type,
                "amount": t.amount,
                "balance_after": t.balance_after,
                "reference_id": t.reference_id,
                "created_at": t.created_at.isoformat(),
            }
            for t in txs
        ],
    }


@router.post("/users/{user_id}/give-item")
async def give_user_item(
    user_id: int,
    body: GiveItemRequest,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    u = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    item = (
        await db.execute(select(ItemCatalog).where(ItemCatalog.id == body.item_id))
    ).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    inv = UserInventory(
        user_id=u.id,
        item_id=item.id,
        acquired_price=item.price_coins,
        source="admin",
        status="available",
    )
    db.add(inv)
    await _log(db, admin, "give_item", u.steam_id, f"item={item.market_hash_name}")
    await db.commit()
    return {"ok": True}


@router.delete("/users/{user_id}/inventory/{inv_id}")
async def remove_user_item(
    user_id: int,
    inv_id: int,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    inv = (
        await db.execute(
            select(UserInventory).where(
                UserInventory.id == inv_id, UserInventory.user_id == user_id
            )
        )
    ).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Inventory item not found")
    inv.status = "removed"
    await _log(db, admin, "remove_item", f"user:{user_id}", f"inv_id={inv_id}")
    await db.commit()
    return {"ok": True}


@router.post("/users/{user_id}/role")
async def update_user_role(
    user_id: int,
    body: RoleUpdate,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    u = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    if u.steam_id in settings.OWNER_STEAM_IDS and body.role != "owner":
        raise HTTPException(status_code=400, detail="Cannot demote owner")
    u.role = body.role
    await _log(db, admin, "update_role", u.steam_id, f"role={body.role}")
    await db.commit()
    return {"id": u.id, "role": u.role}


@router.post("/users/{user_id}/balance")
async def adjust_user_balance(
    user_id: int,
    body: BalanceAdjust,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    u = (
        await db.execute(lock_for_update(select(User).where(User.id == user_id)))
    ).scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    before = u.balance
    u.balance = max(0.0, round(u.balance + body.delta, 2))
    db.add(
        Transaction(
            user_id=u.id,
            tx_type="admin_adjust",
            amount=body.delta,
            balance_before=before,
            balance_after=u.balance,
            reference_id=body.reason[:64],
        )
    )
    await _log(
        db,
        admin,
        "adjust_balance",
        u.steam_id,
        f"delta={body.delta}, reason={body.reason}",
    )
    await db.commit()
    return {"id": u.id, "balance": u.balance}


@router.post("/users/{user_id}/ban")
async def toggle_user_ban(
    user_id: int,
    body: BanToggle,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    u = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    if u.steam_id in settings.OWNER_STEAM_IDS:
        raise HTTPException(status_code=400, detail="Cannot ban owner")
    u.is_banned = body.is_banned
    await _log(db, admin, "ban_toggle", u.steam_id, f"is_banned={body.is_banned}")
    await db.commit()
    return {"id": u.id, "is_banned": u.is_banned}


@router.get("/battles")
async def list_ops_battles(
    id: int | None = Query(default=None, ge=1),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Battle).order_by(desc(Battle.id)).limit(30)
    if id is not None:
        stmt = select(Battle).where(Battle.id == id)
    battles = (await db.execute(stmt)).scalars().all()
    return {
        "battles": [
            {
                "id": b.id,
                "status": b.status,
                "max_players": b.max_players,
                "entry_price": b.entry_price,
                "total_pot": b.total_pot,
                "winner_slot": b.winner_slot,
                "winner_user_id": b.winner_user_id,
                "participants": [
                    {
                        "username": p.username,
                        "is_bot": p.is_bot,
                        "user_id": p.user_id,
                    }
                    for p in b.participants
                ],
                "created_at": b.created_at.isoformat() if b.created_at else None,
            }
            for b in battles
        ]
    }


@router.post("/battles/{battle_id}/cancel")
async def cancel_ops_battle(
    battle_id: int,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    battle = (
        await db.execute(lock_for_update(select(Battle).where(Battle.id == battle_id)))
    ).scalar_one_or_none()
    if not battle:
        raise HTTPException(status_code=404, detail="Battle not found")
    if battle.status != "waiting":
        raise HTTPException(status_code=400, detail="Only waiting battles can be cancelled")

    for p in battle.participants:
        if p.user_id and not p.is_bot:
            u = (
                await db.execute(lock_for_update(select(User).where(User.id == p.user_id)))
            ).scalar_one_or_none()
            if u:
                # Refund entry_price to balance if no skins are returned, or restore in_battle skins
                in_battle_rows = (
                    await db.execute(
                        select(UserInventory).where(
                            UserInventory.user_id == u.id,
                            UserInventory.status == "in_battle",
                        )
                    )
                ).scalars().all()
                if in_battle_rows:
                    for row in in_battle_rows:
                        row.status = "available"
                else:
                    before = u.balance
                    u.balance = round(u.balance + battle.entry_price, 2)
                    db.add(
                        Transaction(
                            user_id=u.id,
                            tx_type="battle_refund",
                            amount=battle.entry_price,
                            balance_before=before,
                            balance_after=u.balance,
                            reference_id=str(battle.id),
                        )
                    )

    battle.status = "cancelled"
    await _log(db, admin, "cancel_battle", f"battle:{battle.id}", f"entry={battle.entry_price}")
    await db.commit()
    return {"id": battle.id, "status": battle.status}


@router.get("/case-battles")
async def list_ops_case_battles(
    id: int | None = Query(default=None, ge=1),
    db: AsyncSession = Depends(get_db),
):
    """Latest case battles, or one battle by its number (what players quote to support)."""
    stmt = select(CaseBattle).order_by(desc(CaseBattle.id)).limit(40)
    if id is not None:
        stmt = select(CaseBattle).where(CaseBattle.id == id)
    rows = (await db.execute(stmt)).scalars().all()
    out = []
    for b in rows:
        dto = _cb_dto(b)
        drops = dto["drops"]
        out.append(
            {
                "id": b.id,
                "mode": b.mode,
                "status": _cb_status(b),
                "max_players": b.max_players,
                "cases": [c.get("title") for c in dto["cases"]],
                "cost_per_player": b.cost_per_player,
                "players": [
                    {
                        "slot": p["slot_index"],
                        "user_id": p["user_id"],
                        "username": p["username"],
                        "is_bot": p["is_bot"],
                        "total_value": p["total_value"],
                    }
                    for p in dto["players"]
                ],
                "winners": dto["winners"],
                "prizes_value": {
                    slot: round(sum(float(it.get("price_coins", 0)) for it in items), 2)
                    for slot, items in dto["prizes"].items()
                },
                "tiebreak": dto["tiebreak"],
                "star_drops": sum(1 for d in drops if d.get("star")),
                "server_seed_hash": b.server_seed_hash,
                "server_seed": b.server_seed if _cb_status(b) == "finished" else None,
                "client_seed": b.client_seed,
                "created_at": b.created_at.isoformat() if b.created_at else None,
            }
        )
    return {"battles": out}


@router.post("/case-battles/{battle_id}/cancel")
async def cancel_ops_case_battle(
    battle_id: int,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    """Cancel a WAITING case battle and refund every real player."""
    battle = (
        await db.execute(lock_for_update(select(CaseBattle).where(CaseBattle.id == battle_id), of=CaseBattle))
    ).scalar_one_or_none()
    if not battle:
        raise HTTPException(status_code=404, detail="Battle not found")
    if battle.status != "waiting":
        raise HTTPException(status_code=400, detail="Only waiting battles can be cancelled")
    await _cb_cancel(battle, db)
    await _log(db, admin, "cancel_case_battle", f"case_battle:{battle.id}", f"cost={battle.cost_per_player}")
    await db.commit()
    await db.refresh(battle)
    await ws_manager.broadcast({"type": "case_battle_update", "battle": _cb_dto(battle)})
    return {"id": battle.id, "status": battle.status}


@router.get("/transactions")
async def list_ops_transactions(
    tx_type: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Transaction).order_by(desc(Transaction.id)).limit(limit)
    if tx_type and tx_type != "all":
        stmt = stmt.where(Transaction.tx_type == tx_type)
    rows = (await db.execute(stmt)).scalars().all()
    return {
        "transactions": [
            {
                "id": t.id,
                "user_id": t.user_id,
                "tx_type": t.tx_type,
                "amount": t.amount,
                "balance_before": t.balance_before,
                "balance_after": t.balance_after,
                "reference_id": t.reference_id,
                "created_at": t.created_at.isoformat(),
            }
            for t in rows
        ]
    }


@router.get("/audit-logs")
async def get_audit_logs(
    action: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(AdminAuditLog).order_by(desc(AdminAuditLog.id)).limit(60)
    if action and action != "all":
        stmt = stmt.where(AdminAuditLog.action == action)
    logs = (await db.execute(stmt)).scalars().all()
    return {
        "logs": [
            {
                "id": l.id,
                "admin_steam_id": l.admin_steam_id,
                "action": l.action,
                "target": l.target,
                "details": l.details,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ]
    }


@router.get("/promos")
async def list_ops_promos(db: AsyncSession = Depends(get_db)):
    promos = (
        await db.execute(select(PromoCode).order_by(desc(PromoCode.id)))
    ).scalars().all()
    return {
        "promos": [
            {
                "id": p.id,
                "code": p.code,
                "promo_type": p.promo_type,
                "value": p.value,
                "max_uses": p.max_uses,
                "used_count": p.used_count,
                "is_active": p.is_active,
            }
            for p in promos
        ]
    }


@router.post("/promos")
async def create_ops_promo(
    body: CreatePromoRequest,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    code_norm = body.code.strip().upper()
    existing = (
        await db.execute(select(PromoCode).where(PromoCode.code == code_norm))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Promo code already exists")
    promo = PromoCode(
        code=code_norm,
        promo_type=body.promo_type,
        value=body.value,
        max_uses=body.max_uses,
        is_active=True,
    )
    db.add(promo)
    await _log(
        db,
        admin,
        "create_promo",
        code_norm,
        f"{body.promo_type}={body.value}, max={body.max_uses}",
    )
    await db.commit()
    await db.refresh(promo)
    return {
        "id": promo.id,
        "code": promo.code,
        "promo_type": promo.promo_type,
        "value": promo.value,
        "max_uses": promo.max_uses,
        "used_count": promo.used_count,
        "is_active": promo.is_active,
    }


@router.post("/promos/{promo_id}/toggle")
async def toggle_ops_promo(
    promo_id: int,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    promo = (
        await db.execute(select(PromoCode).where(PromoCode.id == promo_id))
    ).scalar_one_or_none()
    if not promo:
        raise HTTPException(status_code=404, detail="Promo not found")
    promo.is_active = not promo.is_active
    await _log(db, admin, "toggle_promo", promo.code, f"is_active={promo.is_active}")
    await db.commit()
    return {"id": promo.id, "is_active": promo.is_active}


@router.delete("/promos/{promo_id}")
async def delete_ops_promo(
    promo_id: int,
    admin: User = Depends(require_owner),
    db: AsyncSession = Depends(get_db),
):
    promo = (
        await db.execute(select(PromoCode).where(PromoCode.id == promo_id))
    ).scalar_one_or_none()
    if not promo:
        raise HTTPException(status_code=404, detail="Promo not found")
    code = promo.code
    await db.delete(promo)
    await _log(db, admin, "delete_promo", code, f"id={promo_id}")
    await db.commit()
    return {"deleted": True}
