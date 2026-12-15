"""One-off repair for an existing catalog.db (no network needed).

Old sync used Skinport's `suggested_price`, which is a model estimate and is absurdly high for items nobody sells.
This hides every item with 0 live listings, and items whose price is a single troll listing (30x above all other wears), (price_coins = 0) so it stops appearing in cases / market / upgrader.
The next normal price sync (new logic in services/price_sync.py) restores real prices as soon as listings exist.

Usage:  python scripts/fix_phantom_prices.py [path/to/catalog.db]
"""
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
from app.services.price_sanity import find_outliers  # noqa: E402

db = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "catalog.db"
con = sqlite3.connect(db)
cur = con.cursor()
before = cur.execute("select count(*) from items_catalog where price_coins > 0").fetchone()[0]
cur.execute("update items_catalog set price_usd = 0, price_coins = 0 where quantity <= 0 and price_locked = 0")
rows = cur.execute("select market_hash_name, price_usd, quantity from items_catalog where price_coins > 0").fetchall()
outliers = find_outliers(rows)
for name in sorted(outliers):
    print("outlier hidden:", name)
cur.executemany("update items_catalog set price_usd = 0, price_coins = 0 where market_hash_name = ? and price_locked = 0", [(n,) for n in outliers])
con.commit()
after = cur.execute("select count(*) from items_catalog where price_coins > 0").fetchone()[0]
print(f"{db}: priced items {before} -> {after} (hidden {before - after} items without live listings)")
con.close()
