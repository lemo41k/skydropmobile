import secrets
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.redis_client import action_lock
from app.core.runtime_settings import runtime_config
from app.db.models import PromoCode, PromoRedemption, Transaction, User
from app.db.session import get_db, lock_for_update

router = APIRouter(tags=["promos_referrals"])


class RedeemPromoRequest(BaseModel):
    code: str = Field(min_length=2, max_length=32)


class ApplyReferralRequest(BaseModel):
    code: str = Field(min_length=3, max_length=32)


def _gen_ref_code(user_id: int) -> str:
    return f"REF{user_id}{secrets.token_hex(2).upper()}"


@router.post("/promos/redeem")
async def redeem_promo(
    body: RedeemPromoRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    code_norm = body.code.strip().upper()
    async with action_lock(f"promo:{user.id}"):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()
        promo = (
            await db.execute(
                lock_for_update(select(PromoCode).where(PromoCode.code == code_norm))
            )
        ).scalar_one_or_none()

        if not promo or not promo.is_active:
            raise HTTPException(status_code=404, detail="Promo code not found or inactive")
        if promo.used_count >= promo.max_uses:
            raise HTTPException(status_code=400, detail="Promo code usage limit reached")

        already = (
            await db.execute(
                select(PromoRedemption).where(
                    PromoRedemption.promo_id == promo.id,
                    PromoRedemption.user_id == locked_user.id,
                )
            )
        ).scalar_one_or_none()
        if already:
            raise HTTPException(status_code=400, detail="Promo code already redeemed")

        promo.used_count += 1
        db.add(
            PromoRedemption(
                promo_id=promo.id,
                user_id=locked_user.id,
                bonus_granted=promo.value,
            )
        )

        if promo.promo_type == "balance":
            before = locked_user.balance
            locked_user.balance = round(locked_user.balance + promo.value, 2)
            db.add(
                Transaction(
                    user_id=locked_user.id,
                    tx_type="promo_balance",
                    amount=promo.value,
                    balance_before=before,
                    balance_after=locked_user.balance,
                    reference_id=promo.code,
                )
            )
            await db.commit()
            return {
                "promo_type": "balance",
                "value": promo.value,
                "balance": locked_user.balance,
                "pending_deposit_bonus_pct": locked_user.pending_deposit_bonus_pct,
            }

        # deposit_bonus (%)
        locked_user.pending_deposit_bonus_pct = max(
            locked_user.pending_deposit_bonus_pct, promo.value
        )
        await db.commit()
        return {
            "promo_type": "deposit_bonus",
            "value": promo.value,
            "balance": locked_user.balance,
            "pending_deposit_bonus_pct": locked_user.pending_deposit_bonus_pct,
        }


@router.get("/referrals/stats")
async def get_referral_stats(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not user.referral_code:
        user.referral_code = _gen_ref_code(user.id)
        await db.commit()

    invited_count = (
        await db.execute(select(func.count(User.id)).where(User.referred_by_id == user.id))
    ).scalar_one()

    return {
        "referral_code": user.referral_code,
        "invited_count": invited_count,
        "referral_earnings": round(user.referral_earnings, 2),
        "referral_claimable": round(user.referral_claimable, 2),
        "has_referrer": user.referred_by_id is not None,
    }


@router.post("/referrals/apply")
async def apply_referral_code(
    body: ApplyReferralRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.referred_by_id is not None:
        raise HTTPException(status_code=400, detail="Referral code already applied")

    code_norm = body.code.strip().upper()
    referrer = (
        await db.execute(select(User).where(User.referral_code == code_norm))
    ).scalar_one_or_none()
    if not referrer:
        raise HTTPException(status_code=404, detail="Referral code not found")
    if referrer.id == user.id:
        raise HTTPException(status_code=400, detail="Cannot use your own referral code")

    user.referred_by_id = referrer.id
    # Give new referee +5% deposit bonus + optional signup bonus from runtime_config
    user.pending_deposit_bonus_pct = max(user.pending_deposit_bonus_pct, 5.0)
    signup_bonus = float(runtime_config.get("referral_signup_bonus", 0.0))
    if signup_bonus > 0:
        user.balance = round(user.balance + signup_bonus, 2)
    await db.commit()
    return {
        "referred_by": referrer.username,
        "pending_deposit_bonus_pct": user.pending_deposit_bonus_pct,
    }


@router.post("/referrals/claim")
async def claim_referral_earnings(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with action_lock(f"refclaim:{user.id}"):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()
        if locked_user.referral_claimable <= 0:
            raise HTTPException(status_code=400, detail="No referral earnings to claim")

        amount = round(locked_user.referral_claimable, 2)
        before = locked_user.balance
        locked_user.balance = round(locked_user.balance + amount, 2)
        locked_user.referral_claimable = 0.0
        db.add(
            Transaction(
                user_id=locked_user.id,
                tx_type="referral_claim",
                amount=amount,
                balance_before=before,
                balance_after=locked_user.balance,
            )
        )
        await db.commit()
        return {"claimed": amount, "balance": locked_user.balance}
