from collections.abc import AsyncGenerator

from sqlalchemy import event, inspect, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

is_sqlite = "sqlite" in settings.DATABASE_URL

engine_kwargs: dict = {"echo": False, "future": True}
if not is_sqlite:
    engine_kwargs.update(
        {
            "pool_size": settings.DATABASE_POOL_SIZE,
            "max_overflow": 20,
            "pool_pre_ping": True,
        }
    )

engine = create_async_engine(settings.DATABASE_URL, **engine_kwargs)


@event.listens_for(engine.sync_engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    if is_sqlite:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()


AsyncSessionLocal = async_sessionmaker(
    bind=engine, class_=AsyncSession, expire_on_commit=False, autoflush=False
)


def lock_for_update(stmt, of=None):
    """Apply SELECT ... FOR UPDATE on PostgreSQL; no-op on SQLite."""
    if not is_sqlite:
        return stmt.with_for_update(of=of) if of is not None else stmt.with_for_update()
    return stmt


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


def ensure_columns(sync_conn) -> None:
    """Add columns introduced after the first release to already existing tables (create_all never alters tables)."""
    wanted = [
        ("battle_participants", "paid_cash", "FLOAT NOT NULL DEFAULT 0"),
        ("battle_participants", "staked_json", "TEXT NOT NULL DEFAULT '[]'"),
    ]
    insp = inspect(sync_conn)
    for table, column, ddl in wanted:
        if not insp.has_table(table):
            continue
        if column not in {c["name"] for c in insp.get_columns(table)}:
            sync_conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
