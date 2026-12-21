"""Idempotent database initialization & seed script for Daoan Tianmingren."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.config import Settings, get_settings
from backend.database import create_db_engine, create_session_factory, init_db
from backend.models import AiSetting, User
from backend.security import default_student_password, hash_password

DEFAULT_STAFF = [
    ("T202601", "陈明远", "teacher", "shuyuan2026"),
    ("E202608", "周正衡", "industry", "shuyuan2026"),
]

# Demo students; newly imported or password-reset students always get must_change_password=True.
DEFAULT_STUDENTS = [
    ("2023080412", "陆青川", False),
    ("2023080403", "沈知微", True),
    ("2023080419", "周牧野", False),
    ("2023080425", "许清晏", False),
    ("2023080431", "顾长风", False),
    ("2023080408", "温书瑶", False),
]


def seed_defaults(db: Session, settings: Settings) -> dict:
    """Idempotently ensure default staff, demo students, and singleton AI settings row exist."""
    created_users = 0

    for account, name, role, raw_pwd in DEFAULT_STAFF:
        existing = db.scalar(select(User).where(User.account == account))
        if not existing:
            db.add(
                User(
                    account=account,
                    name=name,
                    role=role,
                    password_hash=hash_password(raw_pwd),
                    must_change_password=False,
                    is_active=True,
                )
            )
            created_users += 1

    for account, name, must_change in DEFAULT_STUDENTS:
        existing = db.scalar(select(User).where(User.account == account))
        if not existing:
            db.add(
                User(
                    account=account,
                    name=name,
                    role="student",
                    password_hash=hash_password(default_student_password(account)),
                    must_change_password=must_change,
                    is_active=True,
                )
            )
            created_users += 1

    ai_row = db.get(AiSetting, 1)
    if not ai_row:
        db.add(
            AiSetting(
                id=1,
                enabled=True,
                base_url=settings.deepseek_default_base_url,
                encrypted_api_key=None,
                chat_model=settings.deepseek_default_chat_model,
                eval_model=settings.deepseek_default_eval_model,
            )
        )

    db.commit()
    return {"created_users": created_users}


def main() -> None:
    settings = get_settings()
    engine = create_db_engine(settings)
    init_db(engine)
    SessionLocal = create_session_factory(engine)
    with SessionLocal() as db:
        result = seed_defaults(db, settings)
    print(f"[seed] Database initialized ({settings.database_url.split('://')[0]}), created_users={result['created_users']}")


if __name__ == "__main__":
    main()
