"""Picks the contents of a case (which skins + drop chances) from an in-memory item universe.

No database and no framework imports, so the same code runs in the seeder and in offline checks.
A candidate is a `Cand`; a spec is one entry of `app.db.cases_catalog.CASES`.

Spec filters (all optional, all combined with AND):
  item_types  - catalog item types, default ("skin",)  e.g. ("keychain",) / ("agent",)
  rarities    - rarity names
  cats        - catalog categories (Rifles / Pistols / Knives / Gloves ...)
  weapons     - exact weapon names (the part before " | "), ANY of them   ("Glock-18", "Karambit", "Sport Gloves")
  names       - substrings, ANY of them must be in the item name   ("Hydra", "Gold") - for skin-name themes
  words       - whole words searched in the skin part of the name  ("Red", "Crimson") - avoids "Fractured" ~ "red"
  not_names   - substrings that must NOT be in the item name
  lo / hi     - allowed item price window as a multiple of the case price
  strict      - themed case: never relax the theme filters (names / words / cats), the case stays "only X"
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from app.services.case_builder import base_name, pick_spread, solve_chances

# a skin can drop from a case only if at least this many offers exist on the market (real, verifiable price)
MIN_DROP_QUANTITY = 3

RED = ["Covert", "Extraordinary"]
ALL = ["Mil-Spec Grade", "Restricted", "Classified", "Covert", "Extraordinary"]


@dataclass(frozen=True)
class Cand:
    id: int
    name: str
    price: float
    rarity: str
    category: str
    item_type: str


def _skin_part(name: str) -> str:
    clean = base_name(name)
    return clean.split(" | ", 1)[1] if " | " in clean else clean


def _weapon_part(name: str) -> str:
    clean = name.replace("StatTrak™ ", "").replace("Souvenir ", "").replace("★ ", "").strip()
    return clean.split(" | ", 1)[0].strip()


def _word_regex(words: list[str]) -> re.Pattern[str]:
    return re.compile(r"\b(?:%s)\b" % "|".join(re.escape(w) for w in words), re.IGNORECASE)


def candidates(
    universe: list[Cand],
    *,
    rarities=None,
    price_lo: float,
    price_hi: float,
    cats=None,
    names=None,
    weapons=None,
    words=None,
    not_names=None,
    item_types=("skin",),
) -> list[Cand]:
    rx = _word_regex(words) if words else None
    names_l = [n.lower() for n in names] if names else None
    weapons_l = {w.lower() for w in weapons} if weapons else None
    not_l = [n.lower() for n in not_names] if not_names else None
    out: list[Cand] = []
    for c in universe:
        if c.item_type not in item_types:
            continue
        if not (price_lo <= c.price <= price_hi):
            continue
        if rarities and c.rarity not in rarities:
            continue
        if cats and c.category not in cats:
            continue
        low = c.name.lower()
        if names_l and not any(n in low for n in names_l):
            continue
        if not_l and any(n in low for n in not_l):
            continue
        if weapons_l and _weapon_part(c.name).lower() not in weapons_l:
            continue
        if rx and not rx.search(_skin_part(c.name)):
            continue
        out.append(c)
    out.sort(key=lambda c: (c.price, c.id))
    return out


def _dto(c: Cand) -> dict:
    return {"id": c.id, "name": c.name, "price": c.price}


def _filters(spec: dict) -> dict:
    return dict(
        cats=spec.get("cats"),
        names=spec.get("names"),
        weapons=spec.get("weapons"),
        words=spec.get("words"),
        not_names=spec.get("not_names"),
        item_types=tuple(spec.get("item_types") or ("skin",)),
    )


def _plan_once(universe: list[Cand], spec: dict) -> list[tuple[int, float]] | None:
    price = float(spec["price"])
    lo_x, hi_x = spec.get("lo", 0.25), spec.get("hi", 12)
    n = spec.get("n", 14 if price < 250 else 12)
    target_ev = price * spec["rtp"]
    flt = _filters(spec)
    is_skin = flt["item_types"] == ("skin",)

    rows = candidates(universe, rarities=spec.get("rarities"), price_lo=price * lo_x, price_hi=price * hi_x, **flt)
    by_id = {r.id: r for r in rows}
    picked = pick_spread([_dto(r) for r in rows], n, price * lo_x, price * hi_x)
    if not picked:
        return None

    def fillers(current: list[dict]) -> list[dict]:
        # cheap "floor" drops so the average can reach the target RTP; a themed case gets themed floor drops
        fill_rarities = ALL if is_skin else None
        pool = candidates(universe, rarities=fill_rarities, price_lo=price * 0.2, price_hi=price * 0.6, **flt)
        if len({base_name(r.name) for r in pool}) < 2 and not spec.get("strict") and not any(flt[k] for k in ("names", "weapons", "words")):
            pool = candidates(universe, rarities=ALL, price_lo=price * 0.2, price_hi=price * 0.6)
        for r in pool:
            by_id.setdefault(r.id, r)
        used = {base_name(p["name"]) for p in current}
        extra = pick_spread([_dto(r) for r in pool], 2, price * 0.25, price * 0.5, used)
        return current + extra

    prices = [p["price"] for p in picked]
    if min(prices) >= target_ev * 0.9:
        picked = fillers(picked)
        prices = [p["price"] for p in picked]

    try:
        chances = solve_chances(prices, target_ev)
    except ValueError:
        picked = fillers(picked)
        prices = [p["price"] for p in picked]
        try:
            chances = solve_chances(prices, target_ev)
        except ValueError:
            return None

    return [(by_id[p["id"]].id, c) for p, c in zip(picked, chances)]


def relaxed_specs(spec: dict) -> list[dict]:
    """Progressively looser versions of a spec, used when the strict one cannot hit the target RTP.
    A `strict` (themed) spec keeps its theme filters: only the price window and the rarity list may widen."""
    wide = {**spec, "hi": max(spec.get("hi", 12), 30)}
    more_rarity = {**wide, "rarities": list(dict.fromkeys([*(spec.get("rarities") or []), "Classified", "Restricted"])) or None, "lo": min(spec.get("lo", 0.25), 0.15), "hi": 60}
    if spec.get("strict"):
        return [wide, more_rarity]
    no_names = {k: v for k, v in wide.items() if k not in ("names", "weapons", "words")}
    any_rare = {**no_names, "rarities": list(dict.fromkeys([*(spec.get("rarities") or []), "Classified"])), "lo": min(spec.get("lo", 0.25), 0.15), "hi": 60}
    anywhere = {k: v for k, v in any_rare.items() if k != "cats"}
    return [wide, no_names, any_rare, anywhere]


def plan_case(universe: list[Cand], spec: dict) -> tuple[list[tuple[int, float]] | None, int]:
    """Return (items with drop chances, relax step). Step 0 = the spec as written; None = could not be built."""
    result = _plan_once(universe, spec)
    if result:
        return result, 0
    for i, relaxed in enumerate(relaxed_specs(spec), start=1):
        result = _plan_once(universe, relaxed)
        if result:
            return result, i
    return None, -1
