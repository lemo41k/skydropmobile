import json
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.provably_fair import generate_server_seed, hash_server_seed
from app.db.cases_seed import seed_cases
from app.db.models import Battle, BattleParticipant, ItemCatalog, ProvablyFairSeed, User


async def seed_initial_data(db: AsyncSession) -> None:
    """Seed cases, demo user, and sample battles if empty."""
    await seed_cases(db)

    user_count = (await db.execute(select(func.count(User.id)))).scalar_one()
    if user_count == 0:
        demo_user = User(
            steam_id="76561198000000001",
            username="UpgraderPro",
            avatar_url="https://avatars.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb_full.jpg",
            balance=25000.0,
            xp=4200,
            rakeback_claimable=125.50,
        )
        db.add(demo_user)
        await db.flush()

        s_seed = generate_server_seed()
        db.add(
            ProvablyFairSeed(
                user_id=demo_user.id,
                server_seed=s_seed,
                server_seed_hash=hash_server_seed(s_seed),
                client_seed="upgrader-default-seed",
                nonce=0,
                is_active=True,
            )
        )
        await _seed_sample_battles(db, demo_user)

    await db.commit()


async def _seed_sample_battles(db: AsyncSession, creator: User) -> None:
    sample_items = (
        await db.execute(
            select(ItemCatalog)
            .where(ItemCatalog.price_coins.between(100, 7000), ItemCatalog.item_type == "skin")
            .order_by(ItemCatalog.price_coins.desc())
            .limit(4)
        )
    ).scalars().all()
    if not sample_items:
        return

    item0 = sample_items[0]
    pot_json = json.dumps([
        {
            "id": item0.id,
            "name": item0.name,
            "image_url": item0.image_url,
            "rarity_color": item0.rarity_color or "#eb4b4b",
            "price_coins": item0.price_coins,
        }
    ])
    battle = Battle(
        creator_id=creator.id,
        max_players=2,
        status="waiting",
        entry_price=round(item0.price_coins, 2),
        total_pot=round(item0.price_coins * 2, 2),
        pot_items_json=pot_json,
        is_private=False,
    )
    db.add(battle)
    await db.flush()
    db.add(
        BattleParticipant(
            battle_id=battle.id,
            user_id=creator.id,
            username=creator.username,
            avatar_url=creator.avatar_url,
            is_bot=False,
            slot_index=0,
        )
    )
