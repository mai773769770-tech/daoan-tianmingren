"""Database engine, session factory, and idempotent additive migrations."""
from __future__ import annotations

import hashlib
import logging
from pathlib import Path
from typing import Dict, Generator, List, Sequence, Tuple

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from backend.config import (
    DEFAULT_CHAT_MODEL,
    DEFAULT_EVAL_MODEL,
    Settings,
    is_official_deepseek_url,
    migrate_official_deepseek_model,
)
from backend.models import Base

logger = logging.getLogger(__name__)
MIGRATION_ADVISORY_LOCK_ID = 7420261223


def pg_advisory_lock_id(key: str) -> int:
    """Deterministic signed 64-bit PostgreSQL advisory lock key."""
    digest = hashlib.sha256(f"daoan:lock:v1:{key}".encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big", signed=True)


def acquire_pg_xact_locks(db: Session, lock_keys: Sequence[str]) -> List[int]:
    """Acquire PostgreSQL transaction-scoped advisory locks in strictly ascending lock_id order.

    Acquiring all locks for a transaction in one canonical sorted pass eliminates AB/BA deadlocks (40P01).
    No-op on non-PostgreSQL dialects (e.g. SQLite).
    """
    bind = db.get_bind()
    if bind is None or bind.dialect.name != "postgresql":
        return []
    lock_ids = sorted({pg_advisory_lock_id(k) for k in lock_keys if k})
    for lock_id in lock_ids:
        db.execute(text("SELECT pg_advisory_xact_lock(:lock_id)"), {"lock_id": lock_id})
    return lock_ids


def lock_account_writes(
    db: Session,
    accounts: Sequence[str],
    extra_keys: Sequence[str] = (),
) -> List[int]:
    """Serialize case-insensitive account creation across all write paths (register, create, bulk import)
    and any co-held locks (e.g. rate-limit buckets) in a single canonical ascending lock_id pass."""
    keys = [f"acct_write:{str(a).strip().lower()}" for a in accounts if str(a or "").strip()]
    keys.extend(k for k in extra_keys if k)
    return acquire_pg_xact_locks(db, keys)


def create_db_engine(settings: Settings) -> Engine:
    url = settings.database_url
    if url.startswith("sqlite:///"):
        db_file = Path(url[len("sqlite:///"):])
        if str(db_file) != ":memory:":
            db_file.parent.mkdir(parents=True, exist_ok=True)
        engine = create_engine(
            url,
            connect_args={"check_same_thread": False},
            future=True,
        )

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_conn, _conn_record):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.execute("PRAGMA journal_mode=WAL")
            cur.close()

        return engine

    # PostgreSQL (tuned for 2c2g server: modest pool size, pre-ping for reliability)
    return create_engine(
        url,
        pool_size=5,
        max_overflow=5,
        pool_pre_ping=True,
        pool_recycle=1800,
        future=True,
    )


def create_session_factory(engine: Engine):
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def _ensure_additive_columns(engine: Engine) -> None:
    """Idempotently add columns introduced after initial schema creation (SQLite & PostgreSQL)."""
    is_pg = engine.dialect.name == "postgresql"
    ts_type = "TIMESTAMPTZ" if is_pg else "TIMESTAMP"
    bool_false = "BOOLEAN NOT NULL DEFAULT FALSE" if is_pg else "BOOLEAN NOT NULL DEFAULT 0"
    json_list = "JSONB NOT NULL DEFAULT '[]'::jsonb" if is_pg else "TEXT NOT NULL DEFAULT '[]'"

    additions: Dict[str, List[Tuple[str, str]]] = {
        "users": [
            ("token_version", "INTEGER NOT NULL DEFAULT 1"),
            ("unlock_all_chapters", bool_false),
        ],
        "chapter_progress": [
            ("gate_passed", bool_false),
            ("gate_score", "INTEGER"),
            ("gate_authority_source", "VARCHAR(64)"),
            ("gate_graded_at", ts_type),
            ("meditation_active", bool_false),
            ("meditation_started_at", ts_type),
            ("meditation_sealed_at", ts_type),
        ],
        "submissions": [
            ("idempotency_key", "VARCHAR(80)"),
            ("ai_eval_status", "VARCHAR(32)"),
            ("ai_eval_message", "VARCHAR(255)"),
            ("ai_eval_run_id", "VARCHAR(64)"),
            ("ai_eval_started_at", ts_type),
        ],
        "reading_records": [
            ("last_heartbeat_at", ts_type),
            ("last_heartbeat_id", "VARCHAR(64)"),
            ("recent_heartbeat_ids", json_list),
        ],
    }

    insp = inspect(engine)
    existing_tables = set(insp.get_table_names())
    with engine.begin() as conn:
        for table_name, cols in additions.items():
            if table_name not in existing_tables:
                continue
            present = {c["name"] for c in insp.get_columns(table_name)}
            for col_name, col_ddl in cols:
                if col_name not in present:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))
        if "users" in existing_tables:
            dup_lower = conn.execute(
                text(
                    "SELECT lower(account) FROM users "
                    "GROUP BY lower(account) HAVING count(*) > 1 LIMIT 1"
                )
            ).scalar()
            if dup_lower is not None:
                logger.warning(
                    "Skipped creating uq_users_account_lower unique index: legacy case-variant duplicate "
                    "account detected (lower(account)=%r). Clean up duplicates before enforcing DB-level "
                    "case-insensitive uniqueness.",
                    dup_lower,
                )
            else:
                try:
                    with conn.begin_nested():
                        conn.execute(
                            text(
                                "CREATE UNIQUE INDEX IF NOT EXISTS uq_users_account_lower "
                                "ON users (lower(account))"
                            )
                        )
                except IntegrityError as exc:
                    logger.warning(
                        "Skipped creating uq_users_account_lower unique index due to concurrent "
                        "case-variant duplicate account write during migration (%s).",
                        exc,
                    )
        if "submissions" in existing_tables:
            conn.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_submissions_user_ch_idem "
                    "ON submissions (user_id, chapter_id, idempotency_key) "
                    "WHERE idempotency_key IS NOT NULL"
                )
            )


def _migrate_official_deepseek_models(engine: Engine) -> None:
    """Idempotently migrate discontinued official DeepSeek model aliases to deepseek-flash.

    Strictly preserves custom models configured against third-party/enterprise gateways.
    """
    insp = inspect(engine)
    if "ai_settings" not in set(insp.get_table_names()):
        return
    with engine.begin() as conn:
        rows = conn.execute(
            text("SELECT id, base_url, chat_model, eval_model FROM ai_settings")
        ).mappings().all()
        for row in rows:
            base_url = row["base_url"]
            if not is_official_deepseek_url(base_url):
                continue
            cur_chat = row["chat_model"]
            cur_eval = row["eval_model"]
            new_chat = migrate_official_deepseek_model(base_url, cur_chat, fallback=DEFAULT_CHAT_MODEL)
            new_eval = migrate_official_deepseek_model(base_url, cur_eval, fallback=DEFAULT_EVAL_MODEL)
            if new_chat != cur_chat or new_eval != cur_eval:
                conn.execute(
                    text(
                        "UPDATE ai_settings SET chat_model = :chat_model, eval_model = :eval_model "
                        "WHERE id = :id"
                    ),
                    {"id": row["id"], "chat_model": new_chat, "eval_model": new_eval},
                )


def _run_migrations_unlocked(engine: Engine) -> None:
    Base.metadata.create_all(bind=engine)
    _ensure_additive_columns(engine)
    _migrate_official_deepseek_models(engine)


def run_migrations(engine: Engine) -> None:
    """Standalone idempotent schema creation and additive migration entrypoint.

    On PostgreSQL, acquires a session-level advisory lock on a dedicated AUTOCOMMIT connection
    so concurrent multi-worker startups serialize DDL cleanly without pg_type/pg_class races.
    """
    if engine.dialect.name == "postgresql":
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as lock_conn:
            lock_conn.execute(
                text("SELECT pg_advisory_lock(:lock_id)"),
                {"lock_id": MIGRATION_ADVISORY_LOCK_ID},
            )
            try:
                _run_migrations_unlocked(engine)
            finally:
                lock_conn.execute(
                    text("SELECT pg_advisory_unlock(:lock_id)"),
                    {"lock_id": MIGRATION_ADVISORY_LOCK_ID},
                )
        return
    _run_migrations_unlocked(engine)


def init_db(engine: Engine) -> None:
    """Idempotently create all database tables and apply additive column migrations."""
    run_migrations(engine)


def session_dependency(session_factory):
    def _get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    return _get_db


if __name__ == "__main__":
    import argparse
    from backend.config import get_settings

    parser = argparse.ArgumentParser(description="Run standalone Daoan DB schema migrations")
    parser.add_argument("--migrate", action="store_true", help="Apply schema creation and additive migrations")
    parser.parse_args()
    _settings = get_settings()
    _engine = create_db_engine(_settings)
    run_migrations(_engine)
    _engine.dispose()
    print(f"[db-migrate] Migrations applied ({_settings.database_url.split('://')[0]}, env={_settings.app_env}).")
