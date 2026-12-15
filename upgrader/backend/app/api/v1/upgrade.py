import json
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.v1.catalog import _catalog_item_dto
from app.core.config import settings
from app.core.provably_fair import compute_roll
from app.core.redis_client import action_lock
from app.core.runtime_settings import runtime_config
from app.db.models import ItemCatalog, ProvablyFairSeed, Transaction, UpgradeHistory, User, UserInventory
from app.db.session import get_db, lock_for_update
from app.ws.manager import ws_manager

router = APIRouter(prefix="/upgrade", tags=["upgrade"])


class UpgradePlayRequest(BaseModel):
    inventory_item_ids: list[int] = Field(default_factory=list)
    balance_amount: float = Field(default=0.0, ge=0.0)
    target_item_id: int
    side: str = Field(default="bottom", pattern="^(bottom|top)$")


@router.post("/play")
async def play_upgrade(
    body: UpgradePlayRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not body.inventory_item_ids and body.balance_amount <= 0:
        raise HTTPException(status_code=400, detail="Select at least one item or balance amount")

    async with action_lock(f"upgrade:{user.id}", ttl_ms=3000):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()

        target_item = (
            await db.execute(select(ItemCatalog).where(ItemCatalog.id == body.target_item_id))
        ).scalar_one_or_none()
        if not target_item or target_item.price_coins <= 0:
            raise HTTPException(status_code=404, detail="Target item not found or unavailable")

        staked_rows: list[UserInventory] = []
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

        items_value = sum(r.item.price_coins or r.acquired_price for r in staked_rows)
        total_stake = round(items_value + body.balance_amount, 2)

        if total_stake <= 0:
            raise HTTPException(status_code=400, detail="Total stake must be positive")
        if body.balance_amount > locked_user.balance:
            raise HTTPException(status_code=400, detail="Insufficient balance")

        house_edge = float(runtime_config["house_edge"])
        min_chance = float(runtime_config["min_chance"])
        max_chance = float(runtime_config["max_chance"])
        rakeback_pct = float(runtime_config["rakeback_percent"])

        raw_chance = (total_stake / target_item.price_coins) * (1.0 - house_edge) * 100.0
        win_chance = round(raw_chance, 2)
        if win_chance < min_chance or win_chance > max_chance:
            raise HTTPException(
                status_code=400,
                detail=f"Win chance ({win_chance}%) must be between {min_chance}% and {max_chance}%",
            )

        pf_seed = (
            await db.execute(
                lock_for_update(
                    select(ProvablyFairSeed).where(
                        ProvablyFairSeed.user_id == locked_user.id,
                        ProvablyFairSeed.is_active == True,
                    )
                )
            )
        ).scalar_one_or_none()
        if not pf_seed:
            raise HTTPException(status_code=500, detail="Active Provably Fair seed missing")

        nonce = pf_seed.nonce
        pf_seed.nonce += 1

        roll = compute_roll(pf_seed.server_seed, pf_seed.client_seed, nonce)
        chance_frac = win_chance / 100.0
        is_win = roll < chance_frac
        target_angle = round(roll * 360.0, 2)

        for r in staked_rows:
            r.status = "upgraded_used"

        if body.balance_amount > 0:
            before = locked_user.balance
            locked_user.balance = round(locked_user.balance - body.balance_amount, 2)
            db.add(
                Transaction(
                    user_id=locked_user.id,
                    tx_type="upgrade_bet",
                    amount=-body.balance_amount,
                    balance_before=before,
                    balance_after=locked_user.balance,
                )
            )

        locked_user.xp += max(1, int(total_stake / 10))
        if not is_win:
            locked_user.rakeback_claimable = round(
                locked_user.rakeback_claimable + total_stake * house_edge * rakeback_pct,
                2,
            )

        # Referral 1% wager commission
        if locked_user.referred_by_id:
            ref_user = (
                await db.execute(lock_for_update(select(User).where(User.id == locked_user.referred_by_id)))
            ).scalar_one_or_none()
            if ref_user:
                ref_pct = float(runtime_config.get("referral_percent", 0.01))
                ref_bonus = round(total_stake * ref_pct, 2)
                if ref_bonus > 0:
                    ref_user.referral_earnings = round(ref_user.referral_earnings + ref_bonus, 2)
                    ref_user.referral_claimable = round(ref_user.referral_claimable + ref_bonus, 2)

        won_inventory_entry = None
        if is_win:
            won_inventory_entry = UserInventory(
                user_id=locked_user.id,
                item_id=target_item.id,
                acquired_price=target_item.price_coins,
                source="upgrade",
                status="available",
            )
            db.add(won_inventory_entry)

        history = UpgradeHistory(
            user_id=locked_user.id,
            seed_id=pf_seed.id,
            nonce=nonce,
            stake_items_json=json.dumps([r.id for r in staked_rows]),
            stake_balance=body.balance_amount,
            total_stake=total_stake,
            target_item_id=target_item.id,
            win_chance=win_chance,
            roll=roll,
            is_win=is_win,
        )
        db.add(history)
        await db.commit()
        if won_inventory_entry:
            await db.refresh(won_inventory_entry)

        if is_win:
            await ws_manager.publish_drop(
                {
                    "id": f"upg-{history.id}",
                    "username": locked_user.username,
                    "mode": "upgrade",
                    "item": _catalog_item_dto(target_item),
                }
            )

        return {
            "id": history.id,
            "is_win": is_win,
            "roll": round(roll, 6),
            "target_angle": target_angle,
            "win_chance": win_chance,
            "total_stake": total_stake,
            "new_balance": locked_user.balance,
            "xp": locked_user.xp,
            "nonce": nonce,
            "won_inventory_id": won_inventory_entry.id if won_inventory_entry else None,
            "target_item": _catalog_item_dto(target_item),
        }


@router.get("/history")
async def get_upgrade_history(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(UpgradeHistory)
            .where(UpgradeHistory.user_id == user.id)
            .order_by(desc(UpgradeHistory.id))
            .limit(30)
        )
    ).scalars().all()
    return {
        "items": [
            {
                "id": r.id,
                "total_stake": r.total_stake,
                "win_chance": r.win_chance,
                "roll": round(r.roll, 6),
                "is_win": r.is_win,
                "nonce": r.nonce,
                "target_item": _catalog_item_dto(r.target_item),
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }
