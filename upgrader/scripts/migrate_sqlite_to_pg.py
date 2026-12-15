"""Migrate items_catalog from local SQLite (catalog.db) to PostgreSQL."""

from __future__ import annotations

import asyncio
import os
import sqlite3
import sys
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.db.models import Base, ItemCatalog  # noqa: E402

SQLITE_PATH = ROOT / "catalog.db"


async def main() -> None:
    pg_url = os.environ.get("DATABASE_URL")
    if not pg_url or "postgresql" not in pg_url:
        raise SystemExit(
            "Set DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/dbname before running."
        )

    engine = create_async_engine(pg_url, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    sqlite_conn = sqlite3.connect(SQLITE_PATH)
    sqlite_conn.row_factory = sqlite3.Row
    rows = sqlite_conn.execute(
        """
        SELECT market_hash_name, name, item_type, category, wear,
               rarity_name, rarity_color, stattrak, souvenir,
               image_url, price_usd, price_coins, quantity, updated_at
        FROM items_catalog
        """
    ).fetchall()
    sqlite_conn.close()

    print(f"Loaded {len(rows)} items from {SQLITE_PATH}")

    Session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    batch_size = 1000
    async with Session() as session:
        for i in range(0, len(rows), batch_size):
            chunk = [dict(r) for r in rows[i : i + batch_size]]
            stmt = pg_insert(ItemCatalog).values(chunk)
            stmt = stmt.on_conflict_do_update(
                index_elements=["market_hash_name"],
                set_={
                    "name": stmt.excluded.name,
                    "price_usd": stmt.excluded.price_usd,
                    "price_coins": stmt.excluded.price_coins,
                    "quantity": stmt.excluded.quantity,
                    "updated_at": stmt.excluded.updated_at,
                },
            )
            await session.execute(stmt)
        await session.commit()

    await engine.dispose()
    print(f"Successfully migrated {len(rows)} items to PostgreSQL.")


if __name__ == "__main__":
    asyncio.run(main())
