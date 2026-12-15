"""Pure helpers that pick skins for a case and compute fair drop chances.

No database access here, so the logic can be unit-tested on plain dicts.
A candidate is a dict: {"id": int, "name": str, "price": float}.
"""
from __future__ import annotations

import bisect
import math
import re

_WEAR_RE = re.compile(r"\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$")


def base_name(name: str) -> str:
    """Skin name without wear suffix / StatTrak prefix (used to avoid duplicates in one case)."""
    clean = _WEAR_RE.sub("", name)
    clean = clean.replace("StatTrak™ ", "").replace("Souvenir ", "")
    return clean.strip()


def pick_spread(candidates: list[dict], n: int, lo: float, hi: float, used_bases: set[str] | None = None) -> list[dict]:
    """Pick up to `n` distinct skins whose prices are spread log-evenly between lo and hi."""
    pool = sorted((c for c in candidates if c["price"] > 0), key=lambda c: (c["price"], c["id"]))
    if not pool or n <= 0:
        return []
    logs = [math.log(c["price"]) for c in pool]
    lo = max(lo, pool[0]["price"])
    hi = min(hi, pool[-1]["price"])
    if hi < lo:
        hi = lo
    used = set(used_bases or set())
    taken: set[int] = set()
    picked: list[dict] = []
    for i in range(n):
        frac = i / (n - 1) if n > 1 else 0.5
        target = math.log(lo) + (math.log(hi) - math.log(lo)) * frac
        start = bisect.bisect_left(logs, target)
        # expand outward from the insertion point until a free, distinct candidate is found
        left, right = start - 1, start
        chosen = None
        while left >= 0 or right < len(pool):
            dl = abs(logs[left] - target) if left >= 0 else float("inf")
            dr = abs(logs[right] - target) if right < len(pool) else float("inf")
            if dl <= dr:
                idx = left
                left -= 1
            else:
                idx = right
                right += 1
            if idx in taken:
                continue
            b = base_name(pool[idx]["name"])
            if b in used:
                continue
            chosen = idx
            used.add(b)
            break
        if chosen is None:
            break
        taken.add(chosen)
        picked.append(pool[chosen])
    return picked


def solve_chances(prices: list[float], target_ev: float) -> list[float]:
    """Return drop chances (percent, sum == 100) so that expected value == target_ev.

    Weight model: w_i = price_i ** -a. EV(a) is monotonically decreasing in a, so bisect.
    Raises ValueError when target_ev is outside the achievable [min_price, max_price] range.
    """
    if not prices:
        return []
    pmin, pmax = min(prices), max(prices)
    if not (pmin < target_ev < pmax):
        raise ValueError(f"target EV {target_ev:.2f} not within [{pmin:.2f}, {pmax:.2f}]")

    def ev(a: float) -> float:
        ws = [p ** (-a) for p in prices]
        return sum(w * p for w, p in zip(ws, prices)) / sum(ws)

    a_lo, a_hi = -4.0, 14.0
    for _ in range(80):
        mid = (a_lo + a_hi) / 2
        if ev(mid) > target_ev:
            a_lo = mid
        else:
            a_hi = mid
    a = (a_lo + a_hi) / 2
    ws = [p ** (-a) for p in prices]
    total = sum(ws)
    chances = [round(w / total * 100.0, 4) for w in ws]
    chances = [max(c, 0.0001) for c in chances]
    # push rounding drift into the most likely item so the sum is exactly 100
    drift = round(100.0 - sum(chances), 4)
    top = max(range(len(chances)), key=lambda i: chances[i])
    chances[top] = round(chances[top] + drift, 4)
    return chances


def case_stats(prices: list[float], chances: list[float], case_price: float) -> dict:
    total = sum(chances) or 1.0
    ev = sum(p * c for p, c in zip(prices, chances)) / total
    profit = sum(c for p, c in zip(prices, chances) if p >= case_price) / total * 100.0
    return {
        "ev": ev,
        "rtp": ev / case_price if case_price else 0.0,
        "profit_chance": profit,
        "min_price": min(prices) if prices else 0.0,
        "max_price": max(prices) if prices else 0.0,
    }
