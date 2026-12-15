from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.redis_client import action_lock, get_cached_json, set_cached_json
from app.db.models import ItemCatalog, Transaction, User, UserInventory
from app.db.session import get_db, lock_for_update
from app.services.price_sync import detect_geo_prefs, fx_rates

router = APIRouter(tags=["catalog_inventory"])


@router.get("/catalog/rates")
async def get_currency_rates():
    return {"base": "USD", "rates": fx_rates}


@router.get("/catalog/geo")
async def get_geo_defaults(request: Request):
    ip = request.headers.get("x-forwarded-for") or (request.client.host if request.client else None)
    return await detect_geo_prefs(ip)


def _catalog_item_dto(item: ItemCatalog) -> dict:
    return {
        "id": item.id,
        "market_hash_name": item.market_hash_name,
        "name": item.name,
        "item_type": item.item_type,
        "category": item.category,
        "wear": item.wear,
        "rarity_name": item.rarity_name,
        "rarity_color": item.rarity_color or "#4b69ff",
        "stattrak": bool(item.stattrak),
        "souvenir": bool(item.souvenir),
        "image_url": item.image_url,
        "price_usd": item.price_usd,
        "price_coins": item.price_coins,
    }


@router.get("/catalog/items")
async def list_catalog_items(
    q: str | None = Query(default=None),
    item_type: str | None = Query(default=None),
    rarity: str | None = Query(default=None),
    price_from: float | None = Query(default=None, ge=0),
    price_to: float | None = Query(default=None, ge=0),
    target_price: float | None = Query(default=None, ge=0),
    sort: str = Query(default="price_desc", pattern="^(price_desc|price_asc|name_asc|closest)$"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    cache_key = f"catalog:{q}:{item_type}:{rarity}:{price_from}:{price_to}:{target_price}:{sort}:{page}:{limit}"
    cached = await get_cached_json(cache_key)
    if cached is not None:
        return cached

    stmt = select(ItemCatalog).where(ItemCatalog.price_coins > 0, ItemCatalog.is_active == True)

    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(ItemCatalog.market_hash_name.ilike(like))
    if item_type and item_type != "all":
        stmt = stmt.where(ItemCatalog.item_type == item_type)
    if rarity and rarity != "all":
        stmt = stmt.where(ItemCatalog.rarity_name == rarity)
    if price_from is not None:
        stmt = stmt.where(ItemCatalog.price_coins >= price_from)
    if price_to is not None:
        stmt = stmt.where(ItemCatalog.price_coins <= price_to)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await db.execute(count_stmt)).scalar_one()

    if sort == "closest" and target_price is not None:
        stmt = stmt.order_by(asc(func.abs(ItemCatalog.price_coins - target_price)))
    elif sort == "price_asc":
        stmt = stmt.order_by(asc(ItemCatalog.price_coins))
    elif sort == "name_asc":
        stmt = stmt.order_by(asc(ItemCatalog.name))
    else:
        stmt = stmt.order_by(desc(ItemCatalog.price_coins))

    stmt = stmt.offset((page - 1) * limit).limit(limit)
    items = (await db.execute(stmt)).scalars().all()

    payload = {
        "total": total,
        "page": page,
        "limit": limit,
        "items": [_catalog_item_dto(it) for it in items],
    }
    await set_cached_json(cache_key, payload)
    return payload


@router.get("/inventory")
async def get_inventory(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(UserInventory)
        .where(UserInventory.user_id == user.id, UserInventory.status == "available")
        .order_by(desc(UserInventory.id))
    )
    rows = (await db.execute(stmt)).scalars().all()
    return {
        "items": [
            {
                "inventory_id": row.id,
                "acquired_price": row.acquired_price,
                "source": row.source,
                "item": _catalog_item_dto(row.item),
            }
            for row in rows
        ]
    }


@router.post("/inventory/{inventory_id}/sell")
async def sell_inventory_item(
    inventory_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with action_lock(f"inv:{user.id}"):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()
        row = (
            await db.execute(
                lock_for_update(
                    select(UserInventory).where(
                        UserInventory.id == inventory_id,
                        UserInventory.user_id == locked_user.id,
                        UserInventory.status == "available",
                    ),
                    of=UserInventory,
                )
            )
        ).scalar_one_or_none()
        if not row:
            raise HTTPException(status_code=404, detail="Item not found in available inventory")

        sell_price = round(row.item.price_coins or row.acquired_price, 2)
        row.status = "sold"
        before = locked_user.balance
        locked_user.balance = round(locked_user.balance + sell_price, 2)
        db.add(
            Transaction(
                user_id=locked_user.id,
                tx_type="sell_item",
                amount=sell_price,
                balance_before=before,
                balance_after=locked_user.balance,
                reference_id=str(row.id),
            )
        )
        await db.commit()
        return {"sold_price": sell_price, "balance": locked_user.balance}


class SellManyRequest(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500)


@router.post("/inventory/sell-many")
async def sell_many_inventory_items(
    body: SellManyRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Sell several inventory items at once (same rules and price as the single sell, one commit)."""
    ids = list(dict.fromkeys(body.ids))
    async with action_lock(f"inv:{user.id}"):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()
        rows = (
            await db.execute(
                lock_for_update(
                    select(UserInventory).where(
                        UserInventory.id.in_(ids),
                        UserInventory.user_id == locked_user.id,
                        UserInventory.status == "available",
                    ),
                    of=UserInventory,
                )
            )
        ).scalars().all()
        if not rows:
            raise HTTPException(status_code=404, detail="Items not found in available inventory")

        total = 0.0
        for row in rows:
            sell_price = round(row.item.price_coins or row.acquired_price, 2)
            row.status = "sold"
            before = locked_user.balance
            locked_user.balance = round(locked_user.balance + sell_price, 2)
            total = round(total + sell_price, 2)
            db.add(
                Transaction(
                    user_id=locked_user.id,
                    tx_type="sell_item",
                    amount=sell_price,
                    balance_before=before,
                    balance_after=locked_user.balance,
                    reference_id=str(row.id),
                )
            )
        await db.commit()
        return {"sold_ids": [r.id for r in rows], "sold_total": total, "balance": locked_user.balance}


@router.post("/inventory/buy/{item_id}")
async def buy_catalog_item(
    item_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    async with action_lock(f"inv:{user.id}"):
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()
        item = (await db.execute(select(ItemCatalog).where(ItemCatalog.id == item_id))).scalar_one_or_none()
        if not item or item.price_coins <= 0:
            raise HTTPException(status_code=404, detail="Item not found or unavailable")

        if locked_user.balance < item.price_coins:
            raise HTTPException(status_code=400, detail="Insufficient balance")

        before = locked_user.balance
        locked_user.balance = round(locked_user.balance - item.price_coins, 2)
        inv = UserInventory(
            user_id=locked_user.id,
            item_id=item.id,
            acquired_price=item.price_coins,
            source="shop",
            status="available",
        )
        db.add(inv)
        db.add(
            Transaction(
                user_id=locked_user.id,
                tx_type="buy_item",
                amount=-item.price_coins,
                balance_before=before,
                balance_after=locked_user.balance,
                reference_id=str(item.id),
            )
        )
        await db.commit()
        await db.refresh(inv)
        return {
            "inventory_id": inv.id,
            "balance": locked_user.balance,
            "item": _catalog_item_dto(item),
        }
