"""SQLAlchemy 2.x ORM models (PostgreSQL JSONB native, SQLite JSON compatible for local tests)."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    false,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


JSON_COL = JSON().with_variant(JSONB(), "postgresql")


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    account: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, index=True)  # student | teacher | industry
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    unlock_all_chapters: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    token_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    motto: Mapped[str] = mapped_column(String(255), default="以零死亡为尺，以真本事为杖", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


# NOTE: uq_users_account_lower is created idempotently in backend/database.py after legacy case-collision pre-check.


class AuthRateLimitEvent(Base):
    """DB-persisted sliding-window rate limit events shared across all Uvicorn workers (SQLite & PostgreSQL)."""

    __tablename__ = "auth_rate_limits"
    __table_args__ = (
        Index("ix_auth_rate_limits_scope_key_ts", "scope", "bucket_key", "created_at"),
        Index("ix_auth_rate_limits_created_at", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scope: Mapped[str] = mapped_column(String(32), nullable=False)
    bucket_key: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[int] = mapped_column(BigInteger, nullable=False)


class ChapterProgress(Base):
    __tablename__ = "chapter_progress"
    __table_args__ = (UniqueConstraint("user_id", "chapter_id", name="uq_progress_user_chapter"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    chapter_id: Mapped[int] = mapped_column(Integer, nullable=False)
    # Server-authoritative AI boundary state (cannot be forged via generic PUT /progress)
    gate_passed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    gate_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    gate_authority_source: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    gate_graded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    meditation_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    meditation_started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    meditation_sealed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    gate_data: Mapped[Dict[str, Any]] = mapped_column(JSON_COL, default=dict, nullable=False)
    meditation_data: Mapped[Dict[str, Any]] = mapped_column(JSON_COL, default=dict, nullable=False)
    snapshot: Mapped[Dict[str, Any]] = mapped_column(JSON_COL, default=dict, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user: Mapped[User] = relationship("User")


class Submission(Base):
    __tablename__ = "submissions"
    __table_args__ = (UniqueConstraint("user_id", "chapter_id", "version", name="uq_submission_user_ch_ver"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    chapter_id: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    chapter_title: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    submission_kind: Mapped[str] = mapped_column(String(40), default="chapter-work", nullable=False)
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, index=True)
    process_snapshot: Mapped[Dict[str, Any]] = mapped_column(JSON_COL, default=dict, nullable=False)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    viewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    viewed_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    ai_eval_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    ai_eval_message: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    ai_eval_run_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    ai_eval_started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship("User", foreign_keys=[user_id])
    files: Mapped[List["SubmissionFile"]] = relationship(
        "SubmissionFile",
        back_populates="submission",
        order_by="SubmissionFile.created_at",
    )


class SubmissionFile(Base):
    __tablename__ = "submission_files"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    submission_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("submissions.id", ondelete="SET NULL"), index=True, nullable=True
    )
    chapter_id: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), default="attachment", nullable=False)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), default="application/octet-stream", nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    user: Mapped[User] = relationship("User")
    submission: Mapped[Optional[Submission]] = relationship("Submission", back_populates="files")


class ReadingRecord(Base):
    __tablename__ = "reading_records"
    __table_args__ = (UniqueConstraint("user_id", "chapter_id", "standard_code", name="uq_reading_user_ch_std"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    chapter_id: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    standard_code: Mapped[str] = mapped_column(String(64), default="JTG-B05-2015", nullable=False)
    accumulated_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_heartbeat_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_heartbeat_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    recent_heartbeat_ids: Mapped[List[str]] = mapped_column(JSON_COL, default=list, nullable=False)
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user: Mapped[User] = relationship("User")


class Assessment(Base):
    __tablename__ = "assessments"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "chapter_id",
            "submission_id",
            "rubric_version",
            "seat",
            name="uq_assessment_scope_seat",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    chapter_id: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    submission_id: Mapped[str] = mapped_column(ForeignKey("submissions.id", ondelete="CASCADE"), index=True, nullable=False)
    submission_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    rubric_version: Mapped[str] = mapped_column(String(64), default="customer-20261221-v3", nullable=False)
    seat: Mapped[str] = mapped_column(String(20), nullable=False)  # self | teacher | industry | ai
    status: Mapped[str] = mapped_column(String(20), default="draft", nullable=False)  # draft | submitted
    items: Mapped[Dict[str, Any]] = mapped_column(JSON_COL, default=dict, nullable=False)
    reflection: Mapped[str] = mapped_column(Text, default="", nullable=False)
    evaluator_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    evaluator_account: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    evaluator_name: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    ai_model: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    evidence_snapshot: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON_COL, nullable=True)
    supplement_text: Mapped[str] = mapped_column(Text, default="", nullable=False)
    history: Mapped[List[Dict[str, Any]]] = mapped_column(JSON_COL, default=list, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    student: Mapped[User] = relationship("User", foreign_keys=[user_id])
    submission: Mapped[Submission] = relationship("Submission")


class AiSetting(Base):
    __tablename__ = "ai_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)  # singleton id=1
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    base_url: Mapped[str] = mapped_column(String(255), default="https://api.deepseek.com", nullable=False)
    encrypted_api_key: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    chat_model: Mapped[str] = mapped_column(String(100), default="deepseek-flash", nullable=False)
    eval_model: Mapped[str] = mapped_column(String(100), default="deepseek-flash", nullable=False)
    updated_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_by_account: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class AiAuditLog(Base):
    __tablename__ = "ai_audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    account: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="", nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)  # invoke | evaluate | test
    chapter_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status_code: Mapped[int] = mapped_column(Integer, nullable=False)
    blocked_reason: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    provider: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    model: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    latency_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    prompt_preview: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
