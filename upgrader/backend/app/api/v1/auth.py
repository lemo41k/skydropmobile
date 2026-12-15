import re
import secrets
import urllib.parse
import xml.etree.ElementTree as ET
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
import httpx

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.provably_fair import generate_server_seed, hash_server_seed
from app.core.security import create_access_token
from app.db.models import ItemCatalog, ProvablyFairSeed, Transaction, User, UserInventory
from app.db.session import get_db

router = APIRouter(prefix="/auth", tags=["auth"])
users_router = APIRouter(prefix="/users", tags=["users"])

STEAM_OPENID_URL = "https://steamcommunity.com/openid/login"
DEFAULT_AVATAR = "https://avatars.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb_full.jpg"


class DemoLoginRequest(BaseModel):
    username: str | None = None


class TradeUrlRequest(BaseModel):
    trade_url: str


class DepositDemoRequest(BaseModel):
    amount: float = 5000.0


def _user_dto(user: User, pf_hash: str | None = None) -> dict:
    return {
        "id": user.id,
        "steam_id": user.steam_id,
        "username": user.username,
        "avatar_url": user.avatar_url,
        "trade_url": user.trade_url,
        "balance": round(user.balance, 2),
        "xp": user.xp,
        "rakeback_claimable": round(user.rakeback_claimable, 2),
        "pending_deposit_bonus_pct": round(user.pending_deposit_bonus_pct, 2),
        "referral_code": user.referral_code,
        "server_seed_hash": pf_hash,
        "is_admin": user.steam_id in settings.OWNER_STEAM_IDS,
    }


async def _fetch_steam_profile(steam_id: str) -> tuple[str, str]:
    """Fetch Steam nickname and avatar via Steam Web API (if key set) or public XML fallback."""
    async with httpx.AsyncClient(timeout=3.5) as client:
        if settings.STEAM_API_KEY:
            try:
                r = await client.get(
                    "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/",
                    params={"key": settings.STEAM_API_KEY, "steamids": steam_id},
                )
                players = r.json().get("response", {}).get("players", [])
                if players:
                    return (
                        players[0].get("personaname") or f"User_{steam_id[-4:]}",
                        players[0].get("avatarfull") or DEFAULT_AVATAR,
                    )
            except Exception:
                pass

        try:
            r = await client.get(f"https://steamcommunity.com/profiles/{steam_id}/?xml=1")
            if r.status_code == 200:
                root = ET.fromstring(r.text)
                nick = root.findtext("steamID")
                avatar = root.findtext("avatarFull")
                if nick or avatar:
                    return (nick or f"User_{steam_id[-4:]}", avatar or DEFAULT_AVATAR)
        except Exception:
            pass

    return (f"Steam_{steam_id[-4:]}", DEFAULT_AVATAR)


async def _get_or_create_user(
    db: AsyncSession, steam_id: str, username: str, avatar_url: str
) -> User:
    result = await db.execute(select(User).where(User.steam_id == steam_id))
    user = result.scalar_one_or_none()

    if not user:
        user = User(
            steam_id=steam_id,
            username=username,
            avatar_url=avatar_url,
            balance=250.0,
            xp=0,
            rakeback_claimable=0.0,
        )
        db.add(user)
        await db.flush()

        s_seed = generate_server_seed()
        db.add(
            ProvablyFairSeed(
                user_id=user.id,
                server_seed=s_seed,
                server_seed_hash=hash_server_seed(s_seed),
                client_seed=secrets.token_hex(8),
                nonce=0,
                is_active=True,
            )
        )
        await db.commit()
        await db.refresh(user)
    else:
        user.username = username
        user.avatar_url = avatar_url
        await db.commit()

    return user


def _forwarded_origin(request: Request) -> str | None:
    """Origin from proxy headers. Chained proxies / tunnels send lists ("https,http", "a.com, b.com"):
    only the first value counts, otherwise Steam gets a broken realm like "https,http://host"."""
    fwd_host = request.headers.get("x-forwarded-host")
    if not fwd_host:
        return None
    host = fwd_host.split(",")[0].strip()
    proto = request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0].strip().lower()
    if proto not in ("http", "https"):
        proto = request.url.scheme if request.url.scheme in ("http", "https") else "https"
    return f"{proto}://{host}" if host else None


def _get_public_origin(request: Request) -> str:
    fwd = _forwarded_origin(request)
    if fwd:
        return fwd
    referer = request.headers.get("referer")
    if referer:
        parsed = urllib.parse.urlparse(referer)
        if parsed.scheme and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}"
    return settings.FRONTEND_URL.rstrip("/")


@router.get("/steam/login")
async def steam_login(request: Request):
    """Redirect user to Steam OpenID 2.0 login page."""
    realm = _get_public_origin(request)
    return_to = f"{realm}{settings.API_V1_PREFIX}/auth/steam/callback"

    params = {
        "openid.ns": "http://specs.openid.net/auth/2.0",
        "openid.mode": "checkid_setup",
        "openid.return_to": return_to,
        "openid.realm": realm,
        "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
        "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
    }
    url = f"{STEAM_OPENID_URL}?{urllib.parse.urlencode(params)}"
    return RedirectResponse(url=url)


@router.get("/steam/callback")
async def steam_callback(request: Request, db: AsyncSession = Depends(get_db)):
    """Verify Steam OpenID 2.0 assertion, upsert user, and redirect with JWT."""
    params = dict(request.query_params)
    if params.get("openid.mode") != "id_res":
        raise HTTPException(status_code=400, detail="Steam authentication cancelled")

    verify_params = dict(params)
    verify_params["openid.mode"] = "check_authentication"

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(STEAM_OPENID_URL, data=verify_params)
        if "is_valid:true" not in resp.text:
            raise HTTPException(status_code=401, detail="Invalid Steam OpenID signature")

    claimed_id = params.get("openid.claimed_id", "")
    match = re.search(r"https?://steamcommunity\.com/openid/id/(\d+)", claimed_id)
    if not match:
        raise HTTPException(status_code=400, detail="Invalid Steam claimed_id")

    steam_id = match.group(1)
    username, avatar_url = await _fetch_steam_profile(steam_id)
    user = await _get_or_create_user(db, steam_id, username, avatar_url)
    token = create_access_token(user.id)

    frontend_base = _forwarded_origin(request) or settings.FRONTEND_URL.rstrip("/")
    return RedirectResponse(url=f"{frontend_base}/?token={token}")


@router.post("/demo-login")
async def demo_login(body: DemoLoginRequest, db: AsyncSession = Depends(get_db)):
    """Instant Steam-style demo login for local testing without Steam."""
    username = (body.username or "").strip() or "UpgraderPro"
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()

    if not user:
        user = User(
            steam_id=f"76561198{secrets.randbelow(900000000) + 100000000}",
            username=username,
            avatar_url=DEFAULT_AVATAR,
            balance=250.0,
            xp=120,
            rakeback_claimable=1.50,
        )
        db.add(user)
        await db.flush()

        s_seed = generate_server_seed()
        db.add(
            ProvablyFairSeed(
                user_id=user.id,
                server_seed=s_seed,
                server_seed_hash=hash_server_seed(s_seed),
                client_seed=secrets.token_hex(8),
                nonce=0,
                is_active=True,
            )
        )

        starter_items = (
            await db.execute(
                select(ItemCatalog)
                .where(ItemCatalog.item_type == "skin", ItemCatalog.price_coins.between(2.0, 35.0))
                .order_by(ItemCatalog.price_coins.desc())
                .limit(4)
            )
        ).scalars().all()
        for it in starter_items:
            db.add(
                UserInventory(
                    user_id=user.id,
                    item_id=it.id,
                    acquired_price=it.price_coins,
                    source="starter",
                    status="available",
                )
            )
        await db.commit()
        await db.refresh(user)
    else:
        inv_check = (
            await db.execute(
                select(UserInventory)
                .where(UserInventory.user_id == user.id, UserInventory.status == "available")
                .limit(1)
            )
        ).scalar_one_or_none()
        if not inv_check:
            starter_items = (
                await db.execute(
                    select(ItemCatalog)
                    .where(ItemCatalog.item_type == "skin", ItemCatalog.price_coins.between(200, 3500))
                    .order_by(ItemCatalog.price_coins.desc())
                    .limit(4)
                )
            ).scalars().all()
            for it in starter_items:
                db.add(
                    UserInventory(
                        user_id=user.id,
                        item_id=it.id,
                        acquired_price=it.price_coins,
                        source="starter",
                        status="available",
                    )
                )
            await db.commit()

    pf = (
        await db.execute(
            select(ProvablyFairSeed).where(
                ProvablyFairSeed.user_id == user.id, ProvablyFairSeed.is_active == True
            )
        )
    ).scalar_one_or_none()
    token = create_access_token(user.id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _user_dto(user, pf.server_seed_hash if pf else None),
    }


@users_router.get("/me")
async def get_me(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    pf = (
        await db.execute(
            select(ProvablyFairSeed).where(
                ProvablyFairSeed.user_id == user.id, ProvablyFairSeed.is_active == True
            )
        )
    ).scalar_one_or_none()
    return _user_dto(user, pf.server_seed_hash if pf else None)


@users_router.patch("/me/trade-url")
async def update_trade_url(
    body: TradeUrlRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if "steamcommunity.com/tradeoffer/new/" not in body.trade_url:
        raise HTTPException(status_code=400, detail="Invalid Steam Trade URL")
    user.trade_url = body.trade_url.strip()
    await db.commit()
    return {"trade_url": user.trade_url}


@users_router.post("/me/deposit-demo")
async def deposit_demo(
    body: DepositDemoRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if body.amount <= 0 or body.amount > 100000:
        raise HTTPException(status_code=400, detail="Amount must be between 1 and 100000")
    bonus_pct = user.pending_deposit_bonus_pct or 0.0
    total_credit = round(body.amount * (1.0 + bonus_pct / 100.0), 2)
    before = user.balance
    user.balance = round(user.balance + total_credit, 2)
    user.pending_deposit_bonus_pct = 0.0
    db.add(
        Transaction(
            user_id=user.id,
            tx_type="deposit_demo",
            amount=total_credit,
            balance_before=before,
            balance_after=user.balance,
            reference_id=f"bonus_pct={bonus_pct}" if bonus_pct > 0 else None,
        )
    )
    await db.commit()
    return {"balance": user.balance, "bonus_pct_applied": bonus_pct}
