import asyncio
import re
import time

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.v1.catalog import _catalog_item_dto
from app.core.provably_fair import compute_roll
from app.core.redis_client import action_lock
from app.core.runtime_settings import runtime_config
from app.db.cases_seed import CASE_META
from app.db.models import ItemCatalog, Pack, ProvablyFairSeed, Transaction, User, UserInventory
from app.db.session import get_db, lock_for_update
from app.services.case_builder import case_stats
from app.ws.manager import ws_manager

router = APIRouter(prefix="/packs", tags=["packs"])

DEFAULT_COLOR = "#3f7cea"
FEED_DELAY_SECONDS = 6.0  # keep the live feed from spoiling the opening animation
_bg_tasks: set[asyncio.Task] = set()
# "Falling star": a secret drop that is NOT in the case pool.
# Chance per single opening, 0.0 .. 1.0 (1.0 = every opening; set e.g. 0.01 for 1%).
STAR_DROP_CHANCE = 0.10  # default 10% (changeable live in the admin panel)
STAR_VALUE_MULT = 2.0  # the star turns the skin that actually dropped into one worth about 2x its price
STAR_NEAREST = 5  # ... one of the N catalog skins closest to that price (picked by the provably-fair roll)
LIST_CACHE_TTL = 20.0  # seconds; the case list is heavy to build and changes very rarely
_list_cache: dict[str, object] = {"ts": 0.0, "data": None}


class OpenPackRequest(BaseModel):
    count: int = Field(default=1, ge=1, le=10)


def _stats(pack: Pack) -> dict:
    prices = [pi.item.price_coins for pi in pack.items]
    chances = [pi.drop_chance for pi in pack.items]
    if not prices:
        return {"ev": 0.0, "rtp": 0.0, "profit_chance": 0.0, "min_price": 0.0, "max_price": 0.0}
    return case_stats(prices, chances, pack.price_coins)


def _skin_label(name: str) -> str:
    """Skin name without wear / StatTrak, e.g. 'AK-47 | Redline'."""
    clean = re.sub(r"\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$", "", name)
    return clean.replace("StatTrak™ ", "").replace("★ ", "").strip()


def _summary(pack: Pack) -> dict:
    meta = CASE_META.get(pack.slug, {})
    stats = _stats(pack)
    by_price = sorted(pack.items, key=lambda pi: pi.item.price_coins, reverse=True)
    top = by_price[0].item if by_price else None
    return {
        "id": pack.id,
        "slug": pack.slug,
        "title": pack.title,
        "category": pack.category,
        "image_url": pack.image_url,
        "price_coins": pack.price_coins,
        "items_count": len(pack.items),
        "color": meta.get("color", DEFAULT_COLOR),
        "color2": meta.get("color2", meta.get("color", DEFAULT_COLOR)),
        "theme": meta.get("theme", "star"),
        "badge": meta.get("badge"),
        # skin names inside the case, so the search box can find a case by what it can drop
        "skins": sorted({_skin_label(pi.item.name) for pi in pack.items}),
        "rtp": round(stats["rtp"] * 100, 2),
        "profit_chance": round(stats["profit_chance"], 2),
        "max_price": round(stats["max_price"], 2),
        "min_price": round(stats["min_price"], 2),
        "top_item": (
            {
                "name": top.name,
                "image_url": top.image_url,
                "rarity_color": top.rarity_color or "#eb4b4b",
                "price_coins": top.price_coins,
            }
            if top
            else None
        ),
        "preview": [
            {"image_url": pi.item.image_url, "name": pi.item.name, "rarity_color": pi.item.rarity_color or "#eb4b4b"}
            for pi in by_price[:3]
        ],
    }


async def _active_pack(db: AsyncSession, slug: str) -> Pack:
    pack = (
        await db.execute(select(Pack).where(Pack.slug == slug, Pack.is_active == True))  # noqa: E712
    ).scalar_one_or_none()
    if not pack or not pack.items:
        raise HTTPException(status_code=404, detail="Case not found")
    return pack


@router.get("")
async def list_packs(db: AsyncSession = Depends(get_db)):
    now = time.monotonic()
    cached = _list_cache["data"]
    if cached is not None and now - float(_list_cache["ts"]) < LIST_CACHE_TTL:
        return cached
    packs = (await db.execute(select(Pack).where(Pack.is_active == True))).scalars().all()  # noqa: E712
    packs = [p for p in packs if p.items]
    packs.sort(key=lambda p: p.price_coins)
    data = {"packs": [_summary(p) for p in packs]}
    _list_cache["data"] = data
    _list_cache["ts"] = now
    return data


@router.get("/{slug}")
async def get_pack(slug: str, db: AsyncSession = Depends(get_db)):
    pack = await _active_pack(db, slug)
    data = _summary(pack)
    total = sum(pi.drop_chance for pi in pack.items) or 1.0
    data["items"] = [
        {
            "drop_chance": round(pi.drop_chance / total * 100.0, 4),
            "item": _catalog_item_dto(pi.item),
        }
        for pi in sorted(pack.items, key=lambda x: x.item.price_coins, reverse=True)
    ]
    return data


async def _star_pool(db: AsyncSession, base: ItemCatalog) -> list[ItemCatalog]:
    """Catalog skins whose price is closest to STAR_VALUE_MULT x the price of the skin that dropped."""
    target = round(float(base.price_coins) * STAR_VALUE_MULT, 2)
    if target <= 0:
        return []
    rows = (
        await db.execute(
            select(ItemCatalog)
            .where(ItemCatalog.is_active == True, ItemCatalog.price_coins > 0, ItemCatalog.id != base.id)  # noqa: E712
            .order_by(func.abs(ItemCatalog.price_coins - target), ItemCatalog.id)
            .limit(STAR_NEAREST)
        )
    ).scalars().all()
    return list(rows)


async def _publish_later(drops: list[dict]) -> None:
    await asyncio.sleep(FEED_DELAY_SECONDS)
    for drop in drops:
        try:
            await ws_manager.publish_drop(drop)
        except Exception:
            pass


@router.post("/{slug}/open")
async def open_pack(
    slug: str,
    body: OpenPackRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not runtime_config.get("cases_enabled", True):
        raise HTTPException(status_code=503, detail="Cases are temporarily disabled")
    async with action_lock(f"case:{user.id}"):
        pack = await _active_pack(db, slug)
        locked_user = (
            await db.execute(lock_for_update(select(User).where(User.id == user.id)))
        ).scalar_one()

        total_cost = round(pack.price_coins * body.count, 2)
        if locked_user.balance < total_cost:
            raise HTTPException(status_code=400, detail="Insufficient balance")

        pf_seed = (
            await db.execute(
                lock_for_update(
                    select(ProvablyFairSeed).where(
                        ProvablyFairSeed.user_id == locked_user.id, ProvablyFairSeed.is_active == True  # noqa: E712
                    )
                )
            )
        ).scalar_one_or_none()
        if not pf_seed:
            raise HTTPException(status_code=500, detail="Active Provably Fair seed missing")

        before = locked_user.balance
        locked_user.balance = round(locked_user.balance - total_cost, 2)
        locked_user.xp += max(1, int(total_cost / 10))
        db.add(
            Transaction(
                user_id=locked_user.id,
                tx_type="pack_buy",
                amount=-total_cost,
                balance_before=before,
                balance_after=locked_user.balance,
                reference_id=pack.slug,
            )
        )

        total_chance = sum(pi.drop_chance for pi in pack.items)
        results = []
        for _ in range(body.count):
            nonce = pf_seed.nonce
            pf_seed.nonce += 1
            roll = compute_roll(pf_seed.server_seed, pf_seed.client_seed, nonce)
            threshold = roll * total_chance
            acc = 0.0
            chosen = pack.items[-1]
            for pi in pack.items:
                acc += pi.drop_chance
                if threshold <= acc:
                    chosen = pi
                    break

            item = chosen.item
            base_item = item
            star = False
            # falling star: separate provably-fair rolls derived from the same server seed / nonce.
            # It upgrades the skin that really dropped into one worth ~2x its price.
            star_chance = float(runtime_config.get("star_drop_chance", STAR_DROP_CHANCE))
            if star_chance > 0 and compute_roll(
                pf_seed.server_seed, f"{pf_seed.client_seed}:star", nonce
            ) < star_chance:
                star_pool = await _star_pool(db, base_item)
                if star_pool:
                    r2 = compute_roll(pf_seed.server_seed, f"{pf_seed.client_seed}:star-item", nonce)
                    item = star_pool[min(len(star_pool) - 1, int(r2 * len(star_pool)))]
                    star = True

            inv = UserInventory(
                user_id=locked_user.id,
                item_id=item.id,
                acquired_price=item.price_coins,
                source="pack_star" if star else "pack",
                status="available",
            )
            db.add(inv)
            await db.flush()
            results.append(
                {
                    "inventory_id": inv.id,
                    "roll": round(roll, 6),
                    "nonce": nonce,
                    "item": _catalog_item_dto(item),
                    "star": star,
                    "base_item": _catalog_item_dto(base_item) if star else None,
                }
            )

        await db.commit()

    drops = [
        {
            "id": f"pack-{res['inventory_id']}",
            "username": locked_user.username,
            "mode": "pack",
            "item": res["item"],
        }
        for res in results
    ]
    task = asyncio.create_task(_publish_later(drops))
    _bg_tasks.add(task)
    task.add_done_callback(_bg_tasks.discard)

    return {
        "new_balance": locked_user.balance,
        "xp": locked_user.xp,
        "cost": total_cost,
        "results": results,
    }
