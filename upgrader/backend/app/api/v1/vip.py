from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_optional_user
from app.db.models import Transaction, User
from app.db.session import get_db

router = APIRouter(prefix="/vip", tags=["vip"])

VIP_TIERS = [
    {"level": 1, "name": "Bronze", "min_xp": 0, "rakeback_rate": 3, "daily_bonus": 25},
    {"level": 2, "name": "Silver", "min_xp": 2500, "rakeback_rate": 5, "daily_bonus": 75},
    {"level": 3, "name": "Gold", "min_xp": 10000, "rakeback_rate": 8, "daily_bonus": 200},
    {"level": 4, "name": "Platinum", "min_xp": 35000, "rakeback_rate": 12, "daily_bonus": 500},
    {"level": 5, "name": "Diamond", "min_xp": 100000, "rakeback_rate": 15, "daily_bonus": 1500},
]


def _get_tier(xp: int) -> dict:
    current = VIP_TIERS[0]
    for tier in VIP_TIERS:
        if xp >= tier["min_xp"]:
            current = tier
    return current


@router.get("/status")
async def vip_status(user: User | None = Depends(get_optional_user)):
    xp = user.xp if user else 0
    current = _get_tier(xp)
    next_tier = next((t for t in VIP_TIERS if t["min_xp"] > xp), None)
    return {
        "tiers": VIP_TIERS,
        "xp": xp,
        "current_tier": current,
        "next_tier": next_tier,
        "rakeback_claimable": round(user.rakeback_claimable, 2) if user else 0.0,
    }


@router.post("/claim-rakeback")
async def claim_rakeback(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.rakeback_claimable <= 0:
        raise HTTPException(status_code=400, detail="No rakeback available to claim")

    amount = round(user.rakeback_claimable, 2)
    before = user.balance
    user.balance = round(user.balance + amount, 2)
    user.rakeback_claimable = 0.0
    db.add(
        Transaction(
            user_id=user.id,
            tx_type="rakeback",
            amount=amount,
            balance_before=before,
            balance_after=user.balance,
        )
    )
    await db.commit()
    return {"claimed": amount, "balance": user.balance}
