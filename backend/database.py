"""Database engine, session factory, and idempotent additive migrations."""
from __future__ import annotations

from pathlib import Path
from typing import Dict, Generator, List, Tuple

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from backend.config import Settings
from backend.models import Base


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

    additions: Dict[str, List[Tuple[str, str]]] = {
        "users": [
            ("token_version", "INTEGER NOT NULL DEFAULT 1"),
        ],
        "chapter_progress": [
            ("gate_passed", bool_false),
            ("gate_score", "INTEGER"),
            ("meditation_active", bool_false),
            ("meditation_started_at", ts_type),
            ("meditation_sealed_at", ts_type),
        ],
        "reading_records": [
            ("last_heartbeat_at", ts_type),
            ("last_heartbeat_id", "VARCHAR(64)"),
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


def init_db(engine: Engine) -> None:
    """Idempotently create all database tables and apply additive column migrations."""
    Base.metadata.create_all(bind=engine)
    _ensure_additive_columns(engine)


def session_dependency(session_factory):
    def _get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    return _get_db
