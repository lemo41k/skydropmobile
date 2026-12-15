from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
DEFAULT_DB_PATH = ROOT_DIR / "catalog.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    PROJECT_NAME: str = "SKYDROP"
    API_V1_PREFIX: str = "/api/v1"
    DATABASE_URL: str = f"sqlite+aiosqlite:///{DEFAULT_DB_PATH}"
    DATABASE_POOL_SIZE: int = 20
    REDIS_URL: str = ""  # e.g. redis://localhost:6379/0
    CATALOG_CACHE_TTL: int = 120
    JWT_SECRET: str = "dev-super-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7

    HOUSE_EDGE: float = 0.05  # 5%
    MIN_UPGRADE_CHANCE: float = 1.0
    MAX_UPGRADE_CHANCE: float = 80.0
    RAKEBACK_PERCENT: float = 0.05  # 5% of house edge / loss XP bonus

    STEAM_API_KEY: str = ""
    FRONTEND_URL: str = "http://localhost:5174"
    OWNER_STEAM_IDS: list[str] = ["76561199084339005", "76561198894184285"]
    OPS_API_PREFIX: str = "/ops-7f3a"

    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173"]


settings = Settings()

# The site owner must always keep access to the hidden admin panel. A copied .env (e.g. from .env.example with a
# placeholder id) used to silently override the list and the panel disappeared, so the default owner is always kept.
DEFAULT_OWNER_STEAM_IDS = ["76561199084339005", "76561198894184285"]
for _sid in DEFAULT_OWNER_STEAM_IDS:
    if _sid not in settings.OWNER_STEAM_IDS:
        settings.OWNER_STEAM_IDS = [*settings.OWNER_STEAM_IDS, _sid]
