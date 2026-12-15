"""Tables for the Case Battles system.

Kept in its own module so the existing models are untouched. The tables are created automatically on startup by
`Base.metadata.create_all` (see app/main.py) because this module is imported by the case_battles router.
"""
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.models import Base, utcnow


class CaseBattle(Base):
    __tablename__ = "case_battles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    creator_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    mode: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    max_players: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    # waiting | live | cancelled  ("finished" is derived from ends_at, see the DTO)
    status: Mapped[str] = mapped_column(String(16), default="waiting", nullable=False, index=True)

    # ordered snapshot of the cases: [{slug,title,image_url,price_coins,color,color2,theme,preview}]
    cases_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    cost_per_player: Mapped[float] = mapped_column(Float, nullable=False)

    # provably fair
    server_seed: Mapped[str] = mapped_column(String(128), nullable=False)
    server_seed_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    client_seed: Mapped[str] = mapped_column(String(48), default="", nullable=False)

    # result (filled when the battle starts)
    drops_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    winners_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    scores_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    prizes_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    tiebreak: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    players: Mapped[list["CaseBattlePlayer"]] = relationship(
        "CaseBattlePlayer",
        back_populates="battle",
        lazy="selectin",
        order_by="CaseBattlePlayer.slot_index",
        cascade="all, delete-orphan",
    )


class CaseBattlePlayer(Base):
    __tablename__ = "case_battle_players"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    battle_id: Mapped[int] = mapped_column(ForeignKey("case_battles.id"), nullable=False, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    username: Mapped[str] = mapped_column(String(128), nullable=False)
    avatar_url: Mapped[str] = mapped_column(Text, nullable=False)
    is_bot: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    slot_index: Mapped[int] = mapped_column(Integer, nullable=False)
    ready: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    paid: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_value: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    battle: Mapped[CaseBattle] = relationship("CaseBattle", back_populates="players")
