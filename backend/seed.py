"""Idempotent database initialization, dev/demo seeding, and production one-time admin bootstrap."""
from __future__ import annotations

import argparse
import secrets
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.config import (
    DEFAULT_CHAT_MODEL,
    DEFAULT_EVAL_MODEL,
    Settings,
    get_settings,
    is_official_deepseek_url,
    migrate_official_deepseek_model,
)
from backend.database import create_db_engine, create_session_factory, init_db
from backend.models import AiSetting, User
from backend.security import default_student_password, hash_password

DEFAULT_STAFF = [
    ("T202601", "吴佩洁", "teacher", "shuyuan2026"),
    ("E202608", "周正衡", "industry", "shuyuan2026"),
]

# Demo students (ONLY seeded in development/demo mode, NEVER in production)
DEFAULT_STUDENTS = [
    ("2023080412", "陆青川", False),
    ("2023080403", "沈知微", True),
    ("2023080419", "周牧野", False),
    ("2023080425", "许清晏", False),
    ("2023080431", "顾长风", False),
    ("2023080408", "温书瑶", False),
]


def ensure_ai_setting_row(db: Session, settings: Settings) -> None:
    ai_row = db.get(AiSetting, 1)
    if not ai_row:
        base_url = settings.deepseek_default_base_url
        try:
            with db.begin_nested():
                db.add(
                    AiSetting(
                        id=1,
                        enabled=True,
                        base_url=base_url,
                        encrypted_api_key=None,
                        chat_model=migrate_official_deepseek_model(
                            base_url, settings.deepseek_default_chat_model, fallback=DEFAULT_CHAT_MODEL
                        ),
                        eval_model=migrate_official_deepseek_model(
                            base_url, settings.deepseek_default_eval_model, fallback=DEFAULT_EVAL_MODEL
                        ),
                    )
                )
                db.flush()
            db.commit()
            return
        except IntegrityError:
            # Another worker concurrently created singleton id=1 during multi-worker startup.
            db.rollback()
            ai_row = db.get(AiSetting, 1)
            if not ai_row:
                return

    if is_official_deepseek_url(ai_row.base_url):
        new_chat = migrate_official_deepseek_model(ai_row.base_url, ai_row.chat_model, fallback=DEFAULT_CHAT_MODEL)
        new_eval = migrate_official_deepseek_model(ai_row.base_url, ai_row.eval_model, fallback=DEFAULT_EVAL_MODEL)
        if new_chat != ai_row.chat_model or new_eval != ai_row.eval_model:
            ai_row.chat_model = new_chat
            ai_row.eval_model = new_eval
            db.commit()


def seed_defaults(db: Session, settings: Settings) -> dict:
    """Ensure singleton AI settings row exists; seed demo accounts ONLY outside production."""
    ensure_ai_setting_row(db, settings)

    if settings.is_production or not settings.demo_mode:
        return {"created_users": 0, "skipped_demo_seed": True}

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
                    token_version=1,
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
                    token_version=1,
                )
            )
            created_users += 1

    db.commit()
    return {"created_users": created_users, "skipped_demo_seed": False}


def bootstrap_production_admin(
    db: Session,
    settings: Settings,
    *,
    account: str = "TADMIN01",
    name: str = "课程管理员",
    role: str = "teacher",
) -> dict:
    """One-time production bootstrap: creates initial staff account with high-entropy password ONLY when no staff exist."""
    ensure_ai_setting_row(db, settings)
    staff_count = db.scalar(
        select(func.count(User.id)).where(User.role.in_(("teacher", "industry")))
    ) or 0
    if int(staff_count) > 0:
        return {
            "created": False,
            "reason": "staff_already_exists",
            "existing_staff_count": int(staff_count),
        }

    clean_account = account.strip().upper()
    clean_name = name.strip() or "课程管理员"
    clean_role = role if role in ("teacher", "industry") else "teacher"
    one_time_password = secrets.token_urlsafe(15)

    user = User(
        account=clean_account,
        name=clean_name,
        role=clean_role,
        password_hash=hash_password(one_time_password),
        must_change_password=True,
        is_active=True,
        token_version=1,
    )
    db.add(user)
    db.commit()
    return {
        "created": True,
        "account": clean_account,
        "name": clean_name,
        "role": clean_role,
        "one_time_password": one_time_password,
        "must_change_password": True,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Daoan Tianmingren DB init/migration/seed tool")
    parser.add_argument("--migrate-only", action="store_true", help="Only run schema creation/migration and AI settings init")
    parser.add_argument("--bootstrap-admin", action="store_true", help="Create initial production teacher with random one-time password if no staff exist")
    parser.add_argument("--account", default="TADMIN01", help="Initial admin account for --bootstrap-admin")
    parser.add_argument("--name", default="课程管理员", help="Initial admin display name for --bootstrap-admin")
    args = parser.parse_args()

    settings = get_settings()
    engine = create_db_engine(settings)
    init_db(engine)
    SessionLocal = create_session_factory(engine)
    with SessionLocal() as db:
        if args.bootstrap_admin:
            res = bootstrap_production_admin(db, settings, account=args.account, name=args.name)
            if res["created"]:
                print(
                    f"[bootstrap-admin] Created initial teacher account={res['account']} name={res['name']} "
                    f"one_time_password={res['one_time_password']} (must_change_password=True; store securely & change immediately)"
                )
            else:
                print(
                    f"[bootstrap-admin] Skipped: {res['existing_staff_count']} staff account(s) already exist."
                )
            return
        if args.migrate_only:
            ensure_ai_setting_row(db, settings)
            print(f"[migrate] Schema migrated ({settings.database_url.split('://')[0]}, env={settings.app_env}).")
            return
        result = seed_defaults(db, settings)
        print(
            f"[seed] Database initialized ({settings.database_url.split('://')[0]}, env={settings.app_env}), "
            f"created_users={result['created_users']}, skipped_demo_seed={result['skipped_demo_seed']}"
        )


if __name__ == "__main__":
    main()
