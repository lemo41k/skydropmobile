"""Seed the themed case catalogue (`app.db.cases_catalog.CASES`, ~110 cases in 12 groups) on top of the existing
`packs` / `pack_items` tables. No schema change: cases are packs, the group is `Pack.category`.

Seeding is idempotent. Bump CASES_SEED_VERSION to rebuild every case from the current catalog
(drop chances are recomputed so each case keeps its target RTP).
"""
from __future__ import annotations

import logging

from sqlalchemy import delete, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.cases_catalog import CASE_META, CASES, LEGACY_SLUGS
from app.db.models import ItemCatalog, Pack, PackItem, SystemSetting
from app.db.session import is_sqlite
from app.services.case_planner import MIN_DROP_QUANTITY, Cand, plan_case

log = logging.getLogger(__name__)

# v4: 111 cases in 12 themed groups (weapon-only, colour, charms/agents ...); drops from skins, charms and agents with live listings
CASES_SEED_VERSION = "cases-v4"

# item types a case may contain (skins; weapon charms / keychains; agents)
CASE_ITEM_TYPES = ("skin", "keychain", "agent")

__all__ = ["CASES", "CASE_META", "CASES_SEED_VERSION", "seed_cases"]


async def _load_universe(db: AsyncSession) -> tuple[list[Cand], dict[int, str | None]]:
    """Every item a case could drop (live listings, real price), loaded once and filtered in memory."""
    rows = (
        await db.execute(
            select(
                ItemCatalog.id,
                ItemCatalog.name,
                ItemCatalog.price_coins,
                ItemCatalog.rarity_name,
                ItemCatalog.category,
                ItemCatalog.item_type,
                ItemCatalog.image_url,
            ).where(
                ItemCatalog.item_type.in_(CASE_ITEM_TYPES),
                ItemCatalog.is_active == True,  # noqa: E712
                ItemCatalog.price_coins > 0,
                ItemCatalog.quantity >= MIN_DROP_QUANTITY,
                ~ItemCatalog.name.ilike("Souvenir%"),
            )
        )
    ).all()
    universe = [
        Cand(id=r[0], name=r[1], price=float(r[2]), rarity=r[3] or "", category=r[4] or "", item_type=r[5]) for r in rows
    ]
    images = {r[0]: r[6] for r in rows}
    return universe, images


async def seed_cases(db: AsyncSession) -> None:
    # uvicorn runs several workers that all execute startup seeding; serialise them on PostgreSQL
    # so cases are never built twice (lock is released on commit at the end of seed_initial_data)
    if not is_sqlite:
        await db.execute(text("SELECT pg_advisory_xact_lock(727001)"))

    setting = await db.get(SystemSetting, "cases_seed_version")
    existing = {p.slug: p for p in (await db.execute(select(Pack))).scalars().all()}

    # hide the old demo packs; the new cases replace them
    for slug in LEGACY_SLUGS:
        if slug in existing and existing[slug].is_active:
            existing[slug].is_active = False

    up_to_date = (
        setting is not None
        and setting.value == CASES_SEED_VERSION
        and all(c["slug"] in existing for c in CASES)
    )
    if up_to_date:
        return

    # no catalog yet -> nothing to build (e.g. empty SQLite); try again on next start
    any_item = (await db.execute(select(ItemCatalog.id).limit(1))).first()
    if not any_item:
        return

    universe, images = await _load_universe(db)
    price_of = {c.id: c.price for c in universe}

    full_rebuild = setting is None or setting.value != CASES_SEED_VERSION
    built = 0
    for spec in CASES:
        if not full_rebuild and spec["slug"] in existing:
            continue
        result, step = plan_case(universe, spec)
        if not result:
            log.warning("Case %s skipped: cannot reach target RTP with available catalog", spec["slug"])
            continue
        if step:
            log.info("Case %s built with relaxed filters (step %d)", spec["slug"], step)
        result.sort(key=lambda t: price_of[t[0]], reverse=True)
        top_image = images.get(result[0][0]) or ""
        pack = existing.get(spec["slug"])
        if pack is None:
            pack = Pack(
                slug=spec["slug"],
                title=spec["title"],
                category=spec["category"],
                image_url=top_image,
                price_coins=float(spec["price"]),
                is_active=True,
            )
            db.add(pack)
            await db.flush()
        else:
            pack.title = spec["title"]
            pack.category = spec["category"]
            pack.image_url = top_image
            pack.price_coins = float(spec["price"])
            pack.is_active = True
            await db.execute(delete(PackItem).where(PackItem.pack_id == pack.id))
            await db.flush()
        for item_id, chance in result:
            db.add(PackItem(pack_id=pack.id, item_id=item_id, drop_chance=chance))
        built += 1

    if setting is None:
        db.add(SystemSetting(key="cases_seed_version", value=CASES_SEED_VERSION))
    else:
        setting.value = CASES_SEED_VERSION
    await db.flush()
    log.info("Cases seeded: %d/%d", built, len(CASES))
