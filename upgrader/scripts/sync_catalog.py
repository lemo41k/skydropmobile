"""Concurrent CS2 items & prices parser (ByMykel CSGO-API + Skinport API) -> SQLite."""

from __future__ import annotations

import asyncio
import sqlite3
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

BYMYKEL_BASE = "https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en"
SKINPORT_URL = "https://api.skinport.com/v1/items?app_id=730&currency=USD&tradable=1"
DB_PATH = Path(__file__).resolve().parent.parent / "catalog.db"
COINS_PER_USD = 1.0

WEAR_SHORT = {
    "Factory New": "FN",
    "Minimal Wear": "MW",
    "Field-Tested": "FT",
    "Well-Worn": "WW",
    "Battle-Scarred": "BS",
}

BYMYKEL_SOURCES: dict[str, str] = {
    "skin": "skins_not_grouped.json",
    "sticker": "stickers.json",
    "crate": "crates.json",
    "agent": "agents.json",
    "keychain": "keychains.json",
    "patch": "patches.json",
    "music_kit": "music_kits.json",
    "graffiti": "graffiti.json",
    "collectible": "collectibles.json",
}


@dataclass(slots=True)
class CatalogItem:
    market_hash_name: str
    name: str
    item_type: str
    category: str | None
    wear: str | None
    rarity_name: str | None
    rarity_color: str | None
    stattrak: int
    souvenir: int
    image_url: str
    price_usd: float
    price_coins: float
    quantity: int
    updated_at: str


def _extract_wear(raw: dict[str, Any]) -> str | None:
    wear_obj = raw.get("wear")
    if isinstance(wear_obj, dict):
        wear_name = wear_obj.get("name")
        if wear_name:
            return WEAR_SHORT.get(wear_name, wear_name)
    return None


def _extract_category(raw: dict[str, Any], item_type: str) -> str | None:
    cat = raw.get("category")
    if isinstance(cat, dict):
        return cat.get("name")
    if isinstance(raw.get("type"), str):
        return raw["type"]
    return item_type


def _normalize_item(
    raw: dict[str, Any],
    item_type: str,
    prices: dict[str, dict[str, Any]],
    now_iso: str,
) -> CatalogItem | None:
    mhn = raw.get("market_hash_name")
    image = raw.get("image")
    name = raw.get("name")
    if not mhn or not image or not name:
        return None

    rarity = raw.get("rarity") if isinstance(raw.get("rarity"), dict) else {}
    price_info = prices.get(mhn, {})
    price_usd = float(
        price_info.get("suggested_price")
        or price_info.get("market_price")
        or price_info.get("mean_price")
        or price_info.get("min_price")
        or 0.0
    )

    return CatalogItem(
        market_hash_name=mhn,
        name=name,
        item_type=item_type,
        category=_extract_category(raw, item_type),
        wear=_extract_wear(raw),
        rarity_name=rarity.get("name"),
        rarity_color=rarity.get("color"),
        stattrak=1 if raw.get("stattrak") else 0,
        souvenir=1 if raw.get("souvenir") else 0,
        image_url=image,
        price_usd=round(price_usd, 4),
        price_coins=round(price_usd * COINS_PER_USD, 2),
        quantity=int(price_info.get("quantity") or 0),
        updated_at=now_iso,
    )


async def fetch_json(client: httpx.AsyncClient, url: str, headers: dict[str, str] | None = None) -> Any:
    resp = await client.get(url, headers=headers)
    resp.raise_for_status()
    return resp.json()


async def fetch_all_sources() -> tuple[dict[str, list[dict[str, Any]]], list[dict[str, Any]]]:
    limits = httpx.Limits(max_connections=20, max_keepalive_connections=10)
    async with httpx.AsyncClient(timeout=30.0, limits=limits) as client:
        tasks: dict[str, asyncio.Task[Any]] = {
            item_type: asyncio.create_task(fetch_json(client, f"{BYMYKEL_BASE}/{filename}"))
            for item_type, filename in BYMYKEL_SOURCES.items()
        }
        skinport_task = asyncio.create_task(
            fetch_json(client, SKINPORT_URL, headers={"Accept-Encoding": "br"})
        )

        results = await asyncio.gather(*tasks.values(), skinport_task)
        by_type = dict(zip(tasks.keys(), results[:-1]))
        skinport_items = results[-1]
        return by_type, skinport_items


def init_db(conn: sqlite3.Connection) -> None:
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS items_catalog (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            market_hash_name TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            item_type TEXT NOT NULL,
            category TEXT,
            wear TEXT,
            rarity_name TEXT,
            rarity_color TEXT,
            stattrak INTEGER NOT NULL DEFAULT 0,
            souvenir INTEGER NOT NULL DEFAULT 0,
            image_url TEXT NOT NULL,
            price_usd REAL NOT NULL DEFAULT 0.0,
            price_coins REAL NOT NULL DEFAULT 0.0,
            quantity INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL
        );
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_items_type ON items_catalog(item_type);")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_items_price ON items_catalog(price_coins);")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_items_name ON items_catalog(name);")
    conn.commit()


def upsert_items(conn: sqlite3.Connection, items: list[CatalogItem]) -> int:
    sql = """
    INSERT INTO items_catalog (
        market_hash_name, name, item_type, category, wear,
        rarity_name, rarity_color, stattrak, souvenir,
        image_url, price_usd, price_coins, quantity, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(market_hash_name) DO UPDATE SET
        name = excluded.name,
        item_type = excluded.item_type,
        category = excluded.category,
        wear = excluded.wear,
        rarity_name = excluded.rarity_name,
        rarity_color = excluded.rarity_color,
        stattrak = excluded.stattrak,
        souvenir = excluded.souvenir,
        image_url = excluded.image_url,
        price_usd = excluded.price_usd,
        price_coins = excluded.price_coins,
        quantity = excluded.quantity,
        updated_at = excluded.updated_at;
    """
    rows = [
        (
            it.market_hash_name,
            it.name,
            it.item_type,
            it.category,
            it.wear,
            it.rarity_name,
            it.rarity_color,
            it.stattrak,
            it.souvenir,
            it.image_url,
            it.price_usd,
            it.price_coins,
            it.quantity,
            it.updated_at,
        )
        for it in items
    ]
    conn.executemany(sql, rows)
    conn.commit()
    return len(rows)


async def main() -> None:
    t0 = time.perf_counter()
    print("Fetching ByMykel CSGO-API & Skinport API concurrently...")
    by_type, skinport_raw = await fetch_all_sources()
    t_fetch = time.perf_counter() - t0
    print(f"Fetched all sources in {t_fetch:.2f}s (Skinport prices: {len(skinport_raw)})")

    prices = {
        entry["market_hash_name"]: entry
        for entry in skinport_raw
        if entry.get("market_hash_name")
    }

    now_iso = datetime.now(timezone.utc).isoformat()
    deduped: dict[str, CatalogItem] = {}

    for item_type, raw_list in by_type.items():
        for raw in raw_list:
            item = _normalize_item(raw, item_type, prices, now_iso)
            if item is not None:
                deduped[item.market_hash_name] = item

    items = list(deduped.values())
    priced_count = sum(1 for it in items if it.price_usd > 0)

    conn = sqlite3.connect(DB_PATH)
    try:
        init_db(conn)
        total = upsert_items(conn, items)
    finally:
        conn.close()

    t_total = time.perf_counter() - t0
    print(f"Saved {total} unique items ({priced_count} with live prices) into {DB_PATH} in {t_total:.2f}s")


if __name__ == "__main__":
    asyncio.run(main())
