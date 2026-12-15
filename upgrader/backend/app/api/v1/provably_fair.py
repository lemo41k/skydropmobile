from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.provably_fair import compute_roll, generate_server_seed, hash_server_seed
from app.db.models import ProvablyFairSeed, User
from app.db.session import get_db

router = APIRouter(prefix="/provably-fair", tags=["provably_fair"])


class ClientSeedRequest(BaseModel):
    client_seed: str = Field(min_length=4, max_length=64)


class VerifyRequest(BaseModel):
    server_seed: str
    client_seed: str
    nonce: int = Field(ge=0)


@router.get("/current")
async def get_current_seeds(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    active = (
        await db.execute(
            select(ProvablyFairSeed).where(ProvablyFairSeed.user_id == user.id, ProvablyFairSeed.is_active == True)
        )
    ).scalar_one_or_none()
    history = (
        await db.execute(
            select(ProvablyFairSeed)
            .where(ProvablyFairSeed.user_id == user.id, ProvablyFairSeed.is_active == False)
            .order_by(desc(ProvablyFairSeed.id))
            .limit(10)
        )
    ).scalars().all()

    return {
        "active": {
            "server_seed_hash": active.server_seed_hash if active else None,
            "client_seed": active.client_seed if active else None,
            "nonce": active.nonce if active else 0,
        },
        "history": [
            {
                "server_seed": h.server_seed,
                "server_seed_hash": h.server_seed_hash,
                "client_seed": h.client_seed,
                "nonce": h.nonce,
                "revealed_at": h.revealed_at.isoformat() if h.revealed_at else None,
            }
            for h in history
        ],
    }


@router.post("/client-seed")
async def update_client_seed(
    body: ClientSeedRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    active = (
        await db.execute(
            select(ProvablyFairSeed).where(ProvablyFairSeed.user_id == user.id, ProvablyFairSeed.is_active == True)
        )
    ).scalar_one_or_none()
    if not active:
        raise HTTPException(status_code=404, detail="Active seed not found")
    active.client_seed = body.client_seed.strip()
    await db.commit()
    return {"client_seed": active.client_seed}


@router.post("/rotate")
async def rotate_server_seed(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    active = (
        await db.execute(
            select(ProvablyFairSeed).where(ProvablyFairSeed.user_id == user.id, ProvablyFairSeed.is_active == True)
        )
    ).scalar_one_or_none()

    revealed_seed = None
    client_seed = "upgrader-seed"
    if active:
        active.is_active = False
        active.revealed_at = datetime.now(timezone.utc)
        revealed_seed = active.server_seed
        client_seed = active.client_seed

    new_seed = generate_server_seed()
    new_hash = hash_server_seed(new_seed)
    db.add(
        ProvablyFairSeed(
            user_id=user.id,
            server_seed=new_seed,
            server_seed_hash=new_hash,
            client_seed=client_seed,
            nonce=0,
            is_active=True,
        )
    )
    await db.commit()
    return {
        "revealed_server_seed": revealed_seed,
        "new_server_seed_hash": new_hash,
        "client_seed": client_seed,
        "nonce": 0,
    }


@router.post("/verify")
async def verify_roll(body: VerifyRequest):
    roll = compute_roll(body.server_seed, body.client_seed, body.nonce)
    return {
        "server_seed_hash": hash_server_seed(body.server_seed),
        "roll": round(roll, 8),
        "angle": round(roll * 360.0, 2),
    }
