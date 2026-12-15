"""Background CS2 price & FX rate synchronizer (Skinport + Open ER API).

Price policy (v11.5): only REAL listings count. Skinport's `suggested_price` is a model estimate that is wildly
inflated for illiquid items (e.g. a Navaja with 0 listings "costing" 3 476 USD), so it is no longer used as a price.
The price is the cheapest live listing (`min_price`); items with no listings get price_coins = 0 (hidden everywhere
that filters price_coins > 0) until a listing appears again.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any

import httpx
from sqlalchemy import select, update

from app.core.redis_client import get_redis
from app.db.models import ItemCatalog
from app.db.session import AsyncSessionLocal
from app.services.price_sanity import find_outliers

SKINPORT_URL = "https://api.skinport.com/v1/items?app_id=730&currency=USD&tradable=1"
FX_URL = "https://open.er-api.com/v6/latest/USD"

# Safety net against troll / stale listings on thin markets.
# If the cheapest listing is more than THIN_MARKET_MAX_RATIO x the median listing it is ignored in favour of the median.
THIN_MARKET_MAX_RATIO = 3.0
# Do not zero out missing items unless the API clearly returned a full catalog (protects against a partial response).
MIN_ITEMS_FOR_CLEANUP = 5000

# Cached FX rates (USD base) — all major EU + global currencies
fx_rates: dict[str, float] = {
    "USD": 1.0,
    "EUR": 0.92,
    "PLN": 4.05,
    "GBP": 0.79,
    "CZK": 23.4,
    "SEK": 10.6,
    "DKK": 6.87,
    "NOK": 10.8,
    "CHF": 0.88,
    "HUF": 372.0,
    "RON": 4.58,
    "BGN": 1.80,
    "UAH": 41.2,
    "RUB": 80.0,
}

COUNTRY_PREFS: dict[str, tuple[str, str]] = {
    "PL": ("PLN", "pl"),
    "DE": ("EUR", "de"),
    "AT": ("EUR", "de"),
    "CH": ("CHF", "de"),
    "FR": ("EUR", "fr"),
    "BE": ("EUR", "fr"),
    "ES": ("EUR", "es"),
    "IT": ("EUR", "en"),
    "NL": ("EUR", "en"),
    "PT": ("EUR", "en"),
    "IE": ("EUR", "en"),
    "FI": ("EUR", "en"),
    "SK": ("EUR", "en"),
    "LT": ("EUR", "en"),
    "LV": ("EUR", "en"),
    "EE": ("EUR", "en"),
    "CZ": ("CZK", "en"),
    "SE": ("SEK", "en"),
    "DK": ("DKK", "en"),
    "NO": ("NOK", "en"),
    "HU": ("HUF", "en"),
    "RO": ("RON", "en"),
    "BG": ("BGN", "en"),
    "GB": ("GBP", "en"),
    "UA": ("UAH", "uk"),
    "RU": ("RUB", "ru"),
    "US": ("USD", "en"),
}


async def detect_geo_prefs(ip: str | None) -> dict[str, str]:
    """Detect currency and language by client IP (defaults to EUR / en)."""
    country = "EU"
    clean_ip = (ip or "").split(",")[0].strip()
    is_local = not clean_ip or clean_ip in ("127.0.0.1", "::1") or clean_ip.startswith("192.168.")
    url = "http://ip-api.com/json/?fields=countryCode" if is_local else f"http://ip-api.com/json/{clean_ip}?fields=countryCode"
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            r = await client.get(url)
            if r.status_code == 200:
                cc = r.json().get("countryCode")
                if cc:
                    country = cc
    except Exception:
        pass
    currency, language = COUNTRY_PREFS.get(country, ("EUR", "en"))
    return {"country": country, "currency": currency, "language": language}


def pick_price(entry: dict[str, Any]) -> float:
    """Real USD price of an item from a Skinport entry, or 0.0 when nobody is selling it."""
    quantity = int(entry.get("quantity") or 0)
    low = float(entry.get("min_price") or 0.0)
    if quantity <= 0 or low <= 0:
        return 0.0
    median = float(entry.get("median_price") or 0.0)
    if median > 0 and low > median * THIN_MARKET_MAX_RATIO:
        return median
    return low


async def sync_prices_once() -> int:
    """Fetch latest Skinport USD prices & FX rates, update items_catalog (1:1 USD) and clear Redis cache."""
    async with httpx.AsyncClient(timeout=30.0) as client:
        sp_resp, fx_resp = await asyncio.gather(
            client.get(SKINPORT_URL, headers={"Accept-Encoding": "br"}),
            client.get(FX_URL),
            return_exceptions=True,
        )

    if isinstance(fx_resp, httpx.Response) and fx_resp.status_code == 200:
        rates = fx_resp.json().get("rates", {})
        for code in list(fx_rates.keys()):
            if code in rates and rates[code]:
                fx_rates[code] = round(float(rates[code]), 4)

    if not isinstance(sp_resp, httpx.Response) or sp_resp.status_code != 200:
        return 0

    sp_items: list[dict[str, Any]] = sp_resp.json()
    now_iso = datetime.now(timezone.utc).isoformat()
    updates: list[dict[str, Any]] = []
    no_listing: list[str] = []
    seen: set[str] = set()

    for entry in sp_items:
        mhn = entry.get("market_hash_name")
        if not mhn:
            continue
        seen.add(mhn)
        quantity = int(entry.get("quantity") or 0)
        price_usd = pick_price(entry)
        if price_usd <= 0:
            # no live listing -> no trustworthy price; hide the item until it is listed again
            no_listing.append(mhn)
            continue
        updates.append(
            {
                "mhn": mhn,
                "price_usd": round(price_usd, 4),
                "price_coins": round(price_usd, 2),
                "quantity": quantity,
                "updated_at": now_iso,
            }
        )

    if not updates:
        return 0  # never wipe prices if the feed came back empty

    # drop prices that are wildly out of line with the other wears of the same skin (single troll listing)
    outliers = find_outliers((u["mhn"], u["price_usd"], u["quantity"]) for u in updates)
    if outliers:
        updates = [u for u in updates if u["mhn"] not in outliers]
        no_listing.extend(outliers)

    async with AsyncSessionLocal() as db:
        for chunk_start in range(0, len(updates), 1000):
            chunk = updates[chunk_start : chunk_start + 1000]
            for row in chunk:
                await db.execute(
                    update(ItemCatalog)
                    .where(ItemCatalog.market_hash_name == row["mhn"], ItemCatalog.price_locked == False)
                    .values(
                        price_usd=row["price_usd"],
                        price_coins=row["price_coins"],
                        quantity=row["quantity"],
                        updated_at=row["updated_at"],
                    )
                )
        # items that Skinport lists with 0 offers -> hide (price 0), keep quantity 0
        for chunk_start in range(0, len(no_listing), 500):
            chunk = no_listing[chunk_start : chunk_start + 500]
            await db.execute(
                update(ItemCatalog)
                .where(ItemCatalog.market_hash_name.in_(chunk), ItemCatalog.price_locked == False)  # noqa: E712
                .values(price_usd=0.0, price_coins=0.0, quantity=0, updated_at=now_iso)
            )
        # items missing from the feed completely (only when the feed looks complete)
        if len(sp_items) >= MIN_ITEMS_FOR_CLEANUP:
            stale = (
                await db.execute(
                    select(ItemCatalog.market_hash_name).where(
                        ItemCatalog.price_coins > 0, ItemCatalog.price_locked == False  # noqa: E712
                    )
                )
            ).scalars().all()
            missing = [m for m in stale if m not in seen]
            for chunk_start in range(0, len(missing), 500):
                chunk = missing[chunk_start : chunk_start + 500]
                await db.execute(
                    update(ItemCatalog)
                    .where(ItemCatalog.market_hash_name.in_(chunk), ItemCatalog.price_locked == False)  # noqa: E712
                    .values(price_usd=0.0, price_coins=0.0, quantity=0, updated_at=now_iso)
                )
        await db.commit()

    redis = get_redis()
    if redis is not None:
        try:
            keys = [k async for k in redis.scan_iter(match="catalog:*", count=500)]
            if keys:
                await redis.delete(*keys)
        except Exception:
            pass

    return len(updates)


async def price_sync_loop(interval_seconds: int = 600) -> None:
    """Periodic background loop (default every 10 minutes)."""
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            await sync_prices_once()
        except asyncio.CancelledError:
            break
        except Exception:
            pass
