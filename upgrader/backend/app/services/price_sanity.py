"""Pure outlier filter for item prices (no third-party imports, usable from scripts).

A single troll / stale listing on a thin market (1-2 offers) can make one wear of a skin cost hundreds of times more
than every other wear of the same skin (e.g. StatTrak Navaja Blue Steel FN at 19 000 $ while the other wears cost
40-70 $). Such a price is not trustworthy, so the item is treated as "no price" until the market confirms it.
"""
from __future__ import annotations

from collections import defaultdict
from typing import Iterable

from app.services.case_builder import base_name

# price must exceed the most expensive OTHER wear/variant of the same skin by this factor ...
OUTLIER_RATIO = 30.0
# ... and the market must be thin (this many offers or fewer) for the item to be flagged
THIN_QUANTITY = 2


def find_outliers(items: Iterable[tuple[str, float, int]]) -> set[str]:
    """items: (market_hash_name, price, quantity). Returns market_hash_names whose price is an outlier."""
    groups: dict[str, list[tuple[str, float, int]]] = defaultdict(list)
    for name, price, qty in items:
        if price > 0:
            groups[base_name(name)].append((name, price, qty))

    bad: set[str] = set()
    for members in groups.values():
        if len(members) < 2:
            continue
        for name, price, qty in members:
            if qty > THIN_QUANTITY:
                continue
            best_other = max(p for n, p, _ in members if n != name)
            if best_other > 0 and price > best_other * OUTLIER_RATIO:
                bad.add(name)
    return bad
