from typing import Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import SystemSetting

runtime_config: dict[str, Any] = {
    "house_edge": settings.HOUSE_EDGE,
    "min_chance": settings.MIN_UPGRADE_CHANCE,
    "max_chance": settings.MAX_UPGRADE_CHANCE,
    "rakeback_percent": settings.RAKEBACK_PERCENT,
    "referral_percent": 0.05,
    "referral_signup_bonus": 0.50,
    "live_feed_enabled": True,
    "live_feed_interval": 1.0,
    "live_feed_visible": True,  # show the live feed panel at all
    "live_feed_rows": 9,  # rows shown in the sidebar feed (3..12)
    "live_feed_show_real": True,  # show drops of real players in the feed
    "live_feed_real_min_price": 0.0,  # hide real drops cheaper than this
    "live_feed_min_price": 1.5,  # simulated drops: usual minimum price
    "live_feed_big_min_price": 40.0,  # simulated drops: minimum price of a "big" drop
    "live_feed_big_share": 0.3,  # simulated drops: share of big drops (0..1)
    "online_visible": True,  # show the online counter
    "online_base": 240,  # added to the real number of connected visitors (0 = show only real people)
    "online_jitter": 0,  # the shown number slowly wobbles by up to +-N
    "sim_battles_enabled": True,
    "sim_battles_min_open": 2,
    "sim_battles_min_price": 4.0,
    "sim_battles_max_price": 65.0,
    "sim_battles_resolve_sec": 14.0,
    "battles_enabled": True,
    "case_battles_enabled": True,
    "cases_enabled": True,
    "star_drop_chance": 0.10,  # falling star when opening a case (0..1)
    "battle_star_chance": 0.10,  # falling star per drop in case battles (0..1)
    "maintenance_mode": False,
    "announcement_text": "",
}

_FLOAT_KEYS = {
    "house_edge",
    "min_chance",
    "max_chance",
    "rakeback_percent",
    "referral_percent",
    "referral_signup_bonus",
    "live_feed_interval",
    "live_feed_real_min_price",
    "live_feed_min_price",
    "live_feed_big_min_price",
    "live_feed_big_share",
    "sim_battles_min_price",
    "sim_battles_max_price",
    "sim_battles_resolve_sec",
    "star_drop_chance",
    "battle_star_chance",
}
_INT_KEYS = {"sim_battles_min_open", "live_feed_rows", "online_base", "online_jitter"}
_BOOL_KEYS = {
    "live_feed_enabled",
    "live_feed_visible",
    "live_feed_show_real",
    "online_visible",
    "sim_battles_enabled",
    "battles_enabled",
    "case_battles_enabled",
    "cases_enabled",
    "maintenance_mode",
}
_STR_KEYS = {"announcement_text"}


async def load_runtime_settings(db: AsyncSession) -> None:
    rows = (await db.execute(select(SystemSetting))).scalars().all()
    for r in rows:
        if r.key in _FLOAT_KEYS:
            try:
                runtime_config[r.key] = float(r.value)
            except ValueError:
                pass
        elif r.key in _INT_KEYS:
            try:
                runtime_config[r.key] = int(float(r.value))
            except ValueError:
                pass
        elif r.key in _BOOL_KEYS:
            runtime_config[r.key] = r.value.lower() == "true"
        elif r.key in _STR_KEYS:
            runtime_config[r.key] = r.value


async def update_runtime_settings(db: AsyncSession, patch: dict[str, Any]) -> dict[str, Any]:
    for key, val in patch.items():
        if key not in runtime_config or val is None:
            continue
        runtime_config[key] = val
        str_val = (
            "true"
            if isinstance(val, bool) and val
            else "false"
            if isinstance(val, bool)
            else str(val)
        )
        existing = (
            await db.execute(select(SystemSetting).where(SystemSetting.key == key))
        ).scalar_one_or_none()
        if existing:
            existing.value = str_val
        else:
            db.add(SystemSetting(key=key, value=str_val))
    await db.commit()
    return dict(runtime_config)
