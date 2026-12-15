"""Case-battle game engine.

Pure functions only (no DB / FastAPI imports) so the rules can be unit-tested in isolation.

Fairness: every drop is derived from HMAC-SHA256(server_seed, "<client_seed>:<slot>:<round>").
The sha256 of the server seed is shown to everybody when the battle is created and the seed itself is
revealed after the battle ends, so anyone can re-compute every roll.
"""
from __future__ import annotations

import hashlib
import hmac
from dataclasses import dataclass

# ---------------------------------------------------------------------------
# Modes
# ---------------------------------------------------------------------------

MODE_SUM_HIGH = "sum_high"      # biggest total wins
MODE_SUM_LOW = "sum_low"        # smallest total wins ("underdog")
MODE_LAST_HIGH = "last_high"    # most expensive LAST drop wins
MODE_LAST_LOW = "last_low"      # cheapest LAST drop wins
MODE_BEST_DROP = "best_drop"    # single most expensive drop of the whole battle wins
MODE_JACKPOT = "jackpot"        # random winner, chance = share of the total value you pulled
MODE_TEAM = "team"              # legacy: 2 vs 2 Classic (kept so old battles still resolve)
TEAM_PREFIX = "team_"           # "team_<mode>" = the same rules played as 2 vs 2

BASE_MODES = (
    MODE_SUM_HIGH,
    MODE_SUM_LOW,
    MODE_LAST_HIGH,
    MODE_LAST_LOW,
    MODE_BEST_DROP,
    MODE_JACKPOT,
)

# every rule set can be played 1v1 (free for all) or 2v2 (teams of two)
ALL_MODES = BASE_MODES + tuple(TEAM_PREFIX + m for m in BASE_MODES)


def split_mode(mode: str) -> tuple[str, bool]:
    """'team_last_high' -> ('last_high', True); legacy 'team' -> ('sum_high', True)."""
    if mode == MODE_TEAM:
        return MODE_SUM_HIGH, True
    if mode.startswith(TEAM_PREFIX):
        return mode[len(TEAM_PREFIX):], True
    return mode, False


def is_team_mode(mode: str) -> bool:
    return split_mode(mode)[1]


MIN_PLAYERS = 2
MAX_PLAYERS = 4
MAX_ROUNDS = 8  # cases in one battle

EPS = 1e-9


def mode_allows_players(mode: str, players: int) -> bool:
    if is_team_mode(mode):
        return players == 4
    return MIN_PLAYERS <= players <= MAX_PLAYERS


def team_of(slot: int) -> int:
    """Slots 0,1 -> team 0; slots 2,3 -> team 1."""
    return 0 if slot < 2 else 1


# ---------------------------------------------------------------------------
# Provably fair rolls
# ---------------------------------------------------------------------------

def roll(server_seed: str, client_seed: str, slot: int, rnd: int) -> float:
    """Deterministic roll in [0, 1)."""
    msg = f"{client_seed}:{slot}:{rnd}".encode("utf-8")
    digest = hmac.new(server_seed.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return int(digest[:12], 16) / float(16**12)


def special_roll(server_seed: str, client_seed: str, label: str) -> float:
    """Roll for battle-level decisions (jackpot / tie-break)."""
    msg = f"{client_seed}:{label}".encode("utf-8")
    digest = hmac.new(server_seed.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return int(digest[:12], 16) / float(16**12)


def star_hit(server_seed: str, client_seed: str, slot: int, rnd: int, chance: float) -> bool:
    """Does the falling star hit this drop? (provably fair, separate label so it never shifts the normal rolls)"""
    return special_roll(server_seed, client_seed, f"star:{slot}:{rnd}") < chance


def star_index(server_seed: str, client_seed: str, slot: int, rnd: int, n: int) -> int:
    """Which of the n candidate skins the star turns the drop into."""
    r = special_roll(server_seed, client_seed, f"star-item:{slot}:{rnd}")
    return min(n - 1, int(r * n))


def pick_index(weights: list[float], r: float) -> int:
    """Pick an index by weight using a roll r in [0, 1)."""
    total = sum(weights)
    if total <= 0:
        return len(weights) - 1
    threshold = r * total
    acc = 0.0
    for i, w in enumerate(weights):
        acc += w
        if threshold < acc:
            return i
    return len(weights) - 1


# ---------------------------------------------------------------------------
# Winner determination
# ---------------------------------------------------------------------------

@dataclass
class Outcome:
    winners: list[int]          # winning slots (2 slots for team mode)
    scores: list[float]         # per slot: the number that decided the battle (for the UI)
    tiebreak: bool = False


def _pick_best(values: list[float], want_max: bool, server_seed: str, client_seed: str) -> tuple[int, bool]:
    best = max(values) if want_max else min(values)
    tied = [i for i, v in enumerate(values) if abs(v - best) <= EPS]
    if len(tied) == 1:
        return tied[0], False
    r = special_roll(server_seed, client_seed, "tiebreak")
    return tied[min(len(tied) - 1, int(r * len(tied)))], True


def determine_outcome(
    mode: str,
    drops: list[list[float]],
    server_seed: str,
    client_seed: str,
) -> Outcome:
    """drops[slot][round] = price of the item that slot pulled in that round."""
    n = len(drops)
    totals = [round(sum(d), 2) for d in drops]

    base, is_team = split_mode(mode)
    if is_team:
        return _team_outcome(base, drops, totals, server_seed, client_seed)

    if mode == MODE_SUM_HIGH:
        w, tie = _pick_best(totals, True, server_seed, client_seed)
        return Outcome([w], totals, tie)

    if mode == MODE_SUM_LOW:
        w, tie = _pick_best(totals, False, server_seed, client_seed)
        return Outcome([w], totals, tie)

    if mode in (MODE_LAST_HIGH, MODE_LAST_LOW):
        last = [d[-1] if d else 0.0 for d in drops]
        w, tie = _pick_best(last, mode == MODE_LAST_HIGH, server_seed, client_seed)
        return Outcome([w], last, tie)

    if mode == MODE_BEST_DROP:
        best = [max(d) if d else 0.0 for d in drops]
        w, tie = _pick_best(best, True, server_seed, client_seed)
        return Outcome([w], best, tie)

    if mode == MODE_JACKPOT:
        pool = sum(totals)
        if pool <= 0:
            return Outcome([0], totals, False)
        r = special_roll(server_seed, client_seed, "jackpot")
        return Outcome([pick_index(totals, r)], totals, False)

    raise ValueError(f"Unknown mode: {mode}")


def _team_outcome(
    base: str,
    drops: list[list[float]],
    totals: list[float],
    server_seed: str,
    client_seed: str,
) -> Outcome:
    """2 vs 2: slots 0,1 are team 0 and slots 2,3 are team 1. Same rules as 1v1, applied to the team.

    scores[slot] is the personal number of that slot for the mode (total / last drop / best drop);
    the team's number is the sum of both teammates, except for best_drop where the single best drop counts.
    """
    if len(drops) != 4:
        raise ValueError("Team mode needs exactly 4 players")

    if base in (MODE_SUM_HIGH, MODE_SUM_LOW, MODE_JACKPOT):
        scores = totals
    elif base in (MODE_LAST_HIGH, MODE_LAST_LOW):
        scores = [d[-1] if d else 0.0 for d in drops]
    elif base == MODE_BEST_DROP:
        scores = [max(d) if d else 0.0 for d in drops]
    else:
        raise ValueError(f"Unknown mode: {base}")

    if base == MODE_BEST_DROP:
        team_vals = [max(scores[0], scores[1]), max(scores[2], scores[3])]
    else:
        team_vals = [round(scores[0] + scores[1], 2), round(scores[2] + scores[3], 2)]

    if base == MODE_JACKPOT:
        if sum(team_vals) <= 0:
            return Outcome([0, 1], scores, False)
        r = special_roll(server_seed, client_seed, "jackpot")
        t, tie = pick_index(team_vals, r), False
    else:
        want_max = base not in (MODE_SUM_LOW, MODE_LAST_LOW)
        t, tie = _pick_best(team_vals, want_max, server_seed, client_seed)

    return Outcome([0, 1] if t == 0 else [2, 3], scores, tie)


# ---------------------------------------------------------------------------
# Prize split
# ---------------------------------------------------------------------------

def split_prizes(items: list[dict], winners: list[int]) -> dict[int, list[dict]]:
    """Distribute the pot between winning slots.

    One winner takes everything. In team mode items are dealt greedily (most expensive first, always to the
    teammate with the smaller sum) so both teammates end up with an almost equal value.
    """
    if len(winners) == 1:
        return {winners[0]: list(items)}
    result: dict[int, list[dict]] = {s: [] for s in winners}
    sums: dict[int, float] = {s: 0.0 for s in winners}
    for it in sorted(items, key=lambda x: float(x["price_coins"]), reverse=True):
        target = min(winners, key=lambda s: (sums[s], s))
        result[target].append(it)
        sums[target] += float(it["price_coins"])
    return result
