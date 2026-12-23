"""Authentication, rate limiting, & profile endpoints (separate student and staff login flows)."""
from __future__ import annotations

import hashlib
import ipaddress
import re
import threading
import time
import unicodedata
from collections import deque
from typing import Deque, Dict, Optional, Sequence

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.config import Settings
from backend.deps import (
    clear_session_cookie,
    get_app_settings,
    get_current_user,
    get_current_user_allow_pwd_change,
    get_db,
    get_optional_user,
    serialize_user,
    set_session_cookie,
)
from backend.models import AuthRateLimitEvent, User, utcnow
from backend.security import hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])

REGISTER_ACCOUNT_RE = re.compile(r"^[A-Za-z0-9_-]{4,32}$")
REGISTER_NAME_MAX_LEN = 40
REGISTER_PASSWORD_MIN_LEN = 8
REGISTER_PASSWORD_MAX_LEN = 128
REGISTER_RATE_WINDOW_MINUTE = 60
REGISTER_RATE_WINDOW_10MIN = 600
REGISTER_RATE_WINDOW_HOUR = 3600
REGISTER_RATE_LIMIT_PRUNE_BATCH = 500


class LoginRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by (ip, account)."""

    def __init__(self, max_attempts: int = 20, window_seconds: int = 300) -> None:
        self.max_attempts = max(1, int(max_attempts))
        self.window_seconds = max(10, int(window_seconds))
        self._lock = threading.Lock()
        self._buckets: Dict[str, Deque[float]] = {}

    def _prune(self, dq: Deque[float], now: float) -> None:
        cutoff = now - self.window_seconds
        while dq and dq[0] <= cutoff:
            dq.popleft()

    def check_and_record(self, ip: str, account: str) -> None:
        now = time.monotonic()
        ip_key = f"ip:{ip}"
        acc_key = f"acc:{ip}:{account.lower()}"
        with self._lock:
            for key, limit in ((acc_key, self.max_attempts), (ip_key, self.max_attempts * 3)):
                dq = self._buckets.setdefault(key, deque())
                self._prune(dq, now)
                if len(dq) >= limit:
                    raise HTTPException(
                        status_code=429,
                        detail={
                            "ok": False,
                            "error": "TOO_MANY_REQUESTS",
                            "message": "登录尝试过于频繁，请稍后再试。",
                        },
                    )
            for key in (acc_key, ip_key):
                self._buckets[key].append(now)
            # Prevent unbounded memory growth
            if len(self._buckets) > 4096:
                for k in list(self._buckets.keys())[:1024]:
                    if not self._buckets[k] or (now - self._buckets[k][-1]) > self.window_seconds:
                        self._buckets.pop(k, None)

    def clear_success(self, ip: str, account: str) -> None:
        acc_key = f"acc:{ip}:{account.lower()}"
        with self._lock:
            self._buckets.pop(acc_key, None)


def _normalize_ip_header(raw: str) -> str:
    val = str(raw or "").strip()
    if not val:
        return ""
    try:
        return str(ipaddress.ip_address(val))
    except ValueError:
        return ""


def _client_ip(request: Request) -> str:
    """Resolve client IP safely: trust X-Real-IP / rightmost X-Forwarded-For only when direct peer is loopback."""
    direct_ip = str(request.client.host).strip() if (request.client and request.client.host) else ""
    if direct_ip in ("127.0.0.1", "::1"):
        real_ip = _normalize_ip_header(request.headers.get("x-real-ip") or "")
        if real_ip:
            return real_ip[:64]
        xff = request.headers.get("x-forwarded-for") or ""
        if xff:
            for part in reversed(xff.split(",")):
                parsed = _normalize_ip_header(part)
                if parsed:
                    return parsed[:64]
    return (direct_ip or "unknown")[:64]


def _has_forbidden_name_chars(name: str) -> bool:
    for ch in name:
        if unicodedata.category(ch) in ("Cc", "Cf", "Cs"):
            return True
        if ch in ("<", ">"):
            return True
    return False


def _pg_rate_limit_lock_id(bucket_name: str) -> int:
    """Deterministic signed 64-bit PostgreSQL advisory lock key for a rate-limit bucket."""
    digest = hashlib.sha256(f"daoan:rl:v1:{bucket_name}".encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big", signed=True)


def _acquire_pg_rate_limit_locks(db: Session, bucket_names: Sequence[str]) -> list[int]:
    """Acquire PostgreSQL transaction-scoped advisory locks in canonical ascending order to prevent deadlocks."""
    bind = db.get_bind()
    if bind is None or bind.dialect.name != "postgresql":
        return []
    lock_ids = sorted({_pg_rate_limit_lock_id(name) for name in bucket_names if name})
    for lock_id in lock_ids:
        db.execute(text("SELECT pg_advisory_xact_lock(:lock_id)"), {"lock_id": lock_id})
    return lock_ids


def _build_prune_expired_rate_limits_stmt(
    now_ts: int,
    batch_size: int = REGISTER_RATE_LIMIT_PRUNE_BATCH,
):
    """Build a bounded DELETE statement (at most `batch_size` expired rows) compatible with SQLite & PostgreSQL."""
    cutoff = now_ts - REGISTER_RATE_WINDOW_HOUR
    stale_ids = (
        select(AuthRateLimitEvent.id)
        .where(AuthRateLimitEvent.created_at <= cutoff)
        .order_by(AuthRateLimitEvent.created_at.asc(), AuthRateLimitEvent.id.asc())
        .limit(max(1, int(batch_size)))
        .with_for_update(skip_locked=True)
    )
    return delete(AuthRateLimitEvent).where(AuthRateLimitEvent.id.in_(stale_ids))


def _enforce_db_rate_limit(
    db: Session,
    *,
    scope: str,
    bucket_key: str,
    window_seconds: int,
    max_count: int,
    now_ts: int,
    message: str,
) -> None:
    cutoff = now_ts - window_seconds
    cnt = int(
        db.scalar(
            select(func.count(AuthRateLimitEvent.id)).where(
                AuthRateLimitEvent.scope == scope,
                AuthRateLimitEvent.bucket_key == bucket_key,
                AuthRateLimitEvent.created_at > cutoff,
            )
        )
        or 0
    )
    if cnt >= max_count:
        blocking_ts = db.scalar(
            select(AuthRateLimitEvent.created_at)
            .where(
                AuthRateLimitEvent.scope == scope,
                AuthRateLimitEvent.bucket_key == bucket_key,
                AuthRateLimitEvent.created_at > cutoff,
            )
            .order_by(AuthRateLimitEvent.created_at.desc())
            .offset(max(0, max_count - 1))
            .limit(1)
        )
        retry_after = max(1, int((blocking_ts if blocking_ts is not None else now_ts) + window_seconds - now_ts))
        raise HTTPException(
            status_code=429,
            detail={
                "ok": False,
                "error": "TOO_MANY_REQUESTS",
                "code": "TOO_MANY_REQUESTS",
                "retryAfter": retry_after,
                "message": message,
            },
            headers={"Retry-After": str(retry_after)},
        )


def _check_and_record_register_attempt(
    request: Request,
    settings: Settings,
    ip: str,
    normalized_account: str,
) -> None:
    """Enforce DB-persisted multi-worker rate limits and commit attempt counters in an isolated session.

    Attempt counters (reg_ip_attempt, reg_account_attempt) are recorded for ALL registration attempts
    including 400/409 validation or conflict failures to block account enumeration and spam, while
    success quotas (reg_ip_success, reg_global_success) are ONLY incremented when a user is created.
    """
    ip_key = (ip or "unknown")[:128]
    acc_key = normalized_account.lower()[:128] if normalized_account else ""
    ip_hourly_attempt_cap = max(settings.register_rate_limit_ip_per_hour * 2, settings.register_rate_limit_ip_per_minute)
    attempt_lock_keys = [f"attempt:ip:{ip_key}"]
    if acc_key:
        attempt_lock_keys.append(f"attempt:acct:{acc_key}")

    with request.app.state.session_factory() as rl_db:
        _acquire_pg_rate_limit_locks(rl_db, attempt_lock_keys)
        now_ts = int(time.time())
        # Bounded cleanup of expired records (> 1 hour, max 500 rows/call) to avoid table bloat and long locks
        rl_db.execute(_build_prune_expired_rate_limits_stmt(now_ts, REGISTER_RATE_LIMIT_PRUNE_BATCH))
        try:
            _enforce_db_rate_limit(
                rl_db,
                scope="reg_ip_attempt",
                bucket_key=ip_key,
                window_seconds=REGISTER_RATE_WINDOW_MINUTE,
                max_count=settings.register_rate_limit_ip_per_minute,
                now_ts=now_ts,
                message="当前网络注册请求过于频繁，请 1 分钟后再试。",
            )
            _enforce_db_rate_limit(
                rl_db,
                scope="reg_ip_attempt",
                bucket_key=ip_key,
                window_seconds=REGISTER_RATE_WINDOW_HOUR,
                max_count=ip_hourly_attempt_cap,
                now_ts=now_ts,
                message="当前网络本小时内注册尝试次数已达上限，请稍后再试。",
            )
            if acc_key:
                _enforce_db_rate_limit(
                    rl_db,
                    scope="reg_account_attempt",
                    bucket_key=acc_key,
                    window_seconds=REGISTER_RATE_WINDOW_10MIN,
                    max_count=settings.register_rate_limit_account_per_10min,
                    now_ts=now_ts,
                    message="该学号短时间内尝试次数过多，请 10 分钟后再试或直接登录。",
                )
            _enforce_db_rate_limit(
                rl_db,
                scope="reg_ip_success",
                bucket_key=ip_key,
                window_seconds=REGISTER_RATE_WINDOW_HOUR,
                max_count=settings.register_rate_limit_ip_per_hour,
                now_ts=now_ts,
                message="当前网络本小时内注册人数已达上限，请稍后再试或联系任课教师导入账号。",
            )
            _enforce_db_rate_limit(
                rl_db,
                scope="reg_global_success",
                bucket_key="global",
                window_seconds=REGISTER_RATE_WINDOW_HOUR,
                max_count=settings.register_rate_limit_global_per_hour,
                now_ts=now_ts,
                message="当前全站自助注册人数较多，请稍后再试或联系任课教师协助开户。",
            )
        except HTTPException:
            rl_db.commit()
            raise

        rl_db.add(AuthRateLimitEvent(scope="reg_ip_attempt", bucket_key=ip_key, created_at=now_ts))
        if acc_key:
            rl_db.add(AuthRateLimitEvent(scope="reg_account_attempt", bucket_key=acc_key, created_at=now_ts))
        rl_db.commit()


class StudentRegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    account: str = Field(..., max_length=128)
    name: str = Field(..., max_length=128)
    password: str = Field(..., max_length=256)
    confirmPassword: Optional[str] = Field(None, max_length=256)
    remember: StrictBool = True


class StudentLoginRequest(BaseModel):
    account: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=1, max_length=128)
    remember: bool = True


class StaffLoginRequest(BaseModel):
    account: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)
    remember: bool = True


class UnifiedLoginRequest(BaseModel):
    account: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)
    name: Optional[str] = None
    portal: Optional[str] = None  # "student" | "staff"
    remember: bool = True


class ChangePasswordRequest(BaseModel):
    old_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _validate_new_pwd(cls, v: str) -> str:
        stripped = (v or "").strip()
        if len(stripped) < 6:
            raise ValueError("新密码去除首尾空格后长度至少为 6 位。")
        return stripped


class ProfileUpdateRequest(BaseModel):
    motto: Optional[str] = Field(None, max_length=255)


def _normalize_student_account(raw: str) -> str:
    acc = unicodedata.normalize("NFKC", str(raw or "")).strip()
    if acc.lower().startswith("stu_"):
        acc = acc[4:]
    return acc


def _verify_password_tolerant(password: str, stored_hash: str) -> bool:
    if verify_password(password, stored_hash):
        return True
    stripped = password.strip()
    if stripped and stripped != password:
        return verify_password(stripped, stored_hash)
    return False


def _do_student_login(
    account_raw: str,
    name_raw: str,
    password: str,
    remember: bool,
    request: Request,
    response: Response,
    db: Session,
    settings: Settings,
) -> dict:
    account = _normalize_student_account(account_raw)
    name = name_raw.strip()
    if not account or not name or not password:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_INPUT", "message": "请完整填写学号、姓名与登录密码。"},
        )

    limiter: LoginRateLimiter = request.app.state.login_rate_limiter
    ip = _client_ip(request)
    limiter.check_and_record(ip, account)

    user = db.scalar(select(User).where(User.account == account, User.role == "student"))
    if not user:
        ci_matches = list(
            db.scalars(
                select(User)
                .where(func.lower(User.account) == account.lower(), User.role == "student")
                .limit(2)
            ).all()
        )
        if len(ci_matches) == 1:
            user = ci_matches[0]
    if not user or not user.is_active or user.name.strip() != name or not _verify_password_tolerant(password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail={"ok": False, "error": "INVALID_CREDENTIALS", "message": "学号、姓名或密码不匹配，请核对后重试。"},
        )
    limiter.clear_success(ip, account)
    token = set_session_cookie(response, request, settings, user, remember=remember)
    return {"ok": True, "user": serialize_user(user), "token": token}


def _do_staff_login(
    account_raw: str,
    password: str,
    remember: bool,
    request: Request,
    response: Response,
    db: Session,
    settings: Settings,
) -> dict:
    cleaned = unicodedata.normalize("NFKC", str(account_raw or "")).strip()
    account = cleaned.upper()
    if not account or not password:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_INPUT", "message": "请完整填写账号与登录口令。"},
        )

    limiter: LoginRateLimiter = request.app.state.login_rate_limiter
    ip = _client_ip(request)
    limiter.check_and_record(ip, account)

    user = db.scalar(select(User).where(User.account == account, User.role.in_(("teacher", "industry"))))
    if not user and cleaned != account:
        user = db.scalar(select(User).where(User.account == cleaned, User.role.in_(("teacher", "industry"))))
    if not user or not user.is_active or not _verify_password_tolerant(password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail={"ok": False, "error": "INVALID_CREDENTIALS", "message": "账号或登录口令有误，请核对工作台凭证。"},
        )
    limiter.clear_success(ip, account)
    token = set_session_cookie(response, request, settings, user, remember=remember)
    return {"ok": True, "user": serialize_user(user), "token": token}


@router.get("/config")
def auth_config(settings: Settings = Depends(get_app_settings)):
    """Public auth UI config so production frontends hide demo quick-fill buttons."""
    return {
        "ok": True,
        "demoMode": settings.demo_mode,
        "appEnv": settings.app_env,
        "selfRegistrationEnabled": bool(settings.allow_self_registration),
        "registrationRules": {
            "accountMinLength": 4,
            "accountMaxLength": 32,
            "accountPattern": "^[A-Za-z0-9_-]{4,32}$",
            "reservedAccountPrefixes": ["stu_"],
            "nameMinLength": 1,
            "nameMaxLength": REGISTER_NAME_MAX_LEN,
            "passwordMinLength": REGISTER_PASSWORD_MIN_LEN,
            "passwordMaxLength": REGISTER_PASSWORD_MAX_LEN,
        },
    }


@router.post("/register", status_code=201)
def student_register(
    body: StudentRegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    """Self-service student registration (strictly hardcoded role='student', classroom-friendly DB rate limit)."""
    if not settings.allow_self_registration:
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "error": "REGISTRATION_DISABLED",
                "code": "REGISTRATION_DISABLED",
                "message": "当前暂未开放学生自助注册，请联系任课教师导入账号。",
            },
        )
    account = unicodedata.normalize("NFKC", str(body.account or "")).strip()
    ip = _client_ip(request)
    _check_and_record_register_attempt(request, settings, ip, account)

    if not account:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_ACCOUNT", "code": "INVALID_ACCOUNT", "message": "请输入学号。"},
        )
    if account.lower().startswith("stu_"):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "ACCOUNT_PREFIX_RESERVED",
                "code": "ACCOUNT_PREFIX_RESERVED",
                "message": "学号不能以系统保留前缀 stu_ 开头。",
            },
        )
    if not REGISTER_ACCOUNT_RE.match(account):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "INVALID_ACCOUNT",
                "code": "INVALID_ACCOUNT",
                "message": "学号需为 4～32 位字母、数字、下划线或短横线。",
            },
        )

    name = str(body.name or "").strip()
    if not name:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_NAME", "code": "INVALID_NAME", "message": "请输入真实姓名。"},
        )
    if len(name) > REGISTER_NAME_MAX_LEN:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "INVALID_NAME",
                "code": "INVALID_NAME",
                "message": f"姓名长度需为 1～{REGISTER_NAME_MAX_LEN} 个字符。",
            },
        )
    if _has_forbidden_name_chars(name):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "INVALID_NAME",
                "code": "INVALID_NAME",
                "message": "姓名包含不支持的控制字符或特殊符号，请重新输入。",
            },
        )

    raw_password = str(body.password or "")
    if any(unicodedata.category(ch) == "Cc" for ch in raw_password):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "INVALID_PASSWORD",
                "code": "INVALID_PASSWORD",
                "message": "密码不能包含换行或控制字符。",
            },
        )
    clean_password = raw_password.strip()
    if (
        not clean_password
        or len(clean_password) < REGISTER_PASSWORD_MIN_LEN
        or len(raw_password) > REGISTER_PASSWORD_MAX_LEN
    ):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "WEAK_PASSWORD",
                "code": "WEAK_PASSWORD",
                "message": f"密码长度需为 {REGISTER_PASSWORD_MIN_LEN}～{REGISTER_PASSWORD_MAX_LEN} 位，且不能为纯空白。",
            },
        )
    if body.confirmPassword is not None and body.confirmPassword != raw_password:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "PASSWORD_MISMATCH",
                "code": "PASSWORD_MISMATCH",
                "message": "两次输入的密码不一致，请核对后重试。",
            },
        )

    existing_id = db.scalar(select(User.id).where(func.lower(User.account) == account.lower()))
    if existing_id is not None:
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "ACCOUNT_EXISTS",
                "code": "ACCOUNT_EXISTS",
                "message": "该学号已注册，请直接登录或联系任课教师重置密码。",
            },
        )

    pwd_hash = hash_password(clean_password)
    user = User(
        account=account,
        name=name,
        role="student",
        password_hash=pwd_hash,
        must_change_password=False,
        is_active=True,
        token_version=1,
    )
    ip_key = (ip or "unknown")[:128]
    try:
        # Serialize success-quota buckets in canonical sorted order within the SAME DB transaction as User insert
        _acquire_pg_rate_limit_locks(db, [f"success:ip:{ip_key}", "success:global"])
        now_commit = int(time.time())
        _enforce_db_rate_limit(
            db,
            scope="reg_ip_success",
            bucket_key=ip_key,
            window_seconds=REGISTER_RATE_WINDOW_HOUR,
            max_count=settings.register_rate_limit_ip_per_hour,
            now_ts=now_commit,
            message="当前网络本小时内注册人数已达上限，请稍后再试或联系任课教师导入账号。",
        )
        _enforce_db_rate_limit(
            db,
            scope="reg_global_success",
            bucket_key="global",
            window_seconds=REGISTER_RATE_WINDOW_HOUR,
            max_count=settings.register_rate_limit_global_per_hour,
            now_ts=now_commit,
            message="当前全站自助注册人数较多，请稍后再试或联系任课教师协助开户。",
        )
        existing_locked = db.scalar(select(User.id).where(func.lower(User.account) == account.lower()))
        if existing_locked is not None:
            raise HTTPException(
                status_code=409,
                detail={
                    "ok": False,
                    "error": "ACCOUNT_EXISTS",
                    "code": "ACCOUNT_EXISTS",
                    "message": "该学号已注册，请直接登录或联系任课教师重置密码。",
                },
            )
        db.add(user)
        db.flush()
        db.add(AuthRateLimitEvent(scope="reg_ip_success", bucket_key=ip_key, created_at=now_commit))
        db.add(AuthRateLimitEvent(scope="reg_global_success", bucket_key="global", created_at=now_commit))
        db.commit()
        db.refresh(user)
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "ACCOUNT_EXISTS",
                "code": "ACCOUNT_EXISTS",
                "message": "该学号已注册，请直接登录或联系任课教师重置密码。",
            },
        )

    token = set_session_cookie(response, request, settings, user, remember=bool(body.remember))
    return {"ok": True, "user": serialize_user(user), "token": token}


@router.post("/student/login")
def student_login(
    body: StudentLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    return _do_student_login(body.account, body.name, body.password, body.remember, request, response, db, settings)


@router.post("/staff/login")
def staff_login(
    body: StaffLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    return _do_staff_login(body.account, body.password, body.remember, request, response, db, settings)


@router.post("/login")
def unified_login(
    body: UnifiedLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    portal = (body.portal or "").strip().lower()
    if portal == "student" or (body.name is not None and portal != "staff"):
        return _do_student_login(body.account, body.name or "", body.password, body.remember, request, response, db, settings)
    return _do_staff_login(body.account, body.password, body.remember, request, response, db, settings)


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    settings: Settings = Depends(get_app_settings),
):
    clear_session_cookie(response, request, settings)
    return {"ok": True}


@router.get("/me")
def me(user: Optional[User] = Depends(get_optional_user)):
    if user is None:
        return {"ok": True, "authenticated": False, "user": None}
    return {"ok": True, "authenticated": True, "user": serialize_user(user)}


@router.post("/change-password")
def change_password(
    body: ChangePasswordRequest,
    request: Request,
    response: Response,
    user: User = Depends(get_current_user_allow_pwd_change),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    if not _verify_password_tolerant(body.old_password, user.password_hash):
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "WRONG_PASSWORD", "message": "原密码不正确。"},
        )
    new_pwd = body.new_password.strip()
    if len(new_pwd) < 6:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "WEAK_PASSWORD", "message": "新密码长度至少为 6 位。"},
        )
    if new_pwd == body.old_password.strip():
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "SAME_PASSWORD", "message": "新密码不能与原密码相同。"},
        )
    # SQL atomic token_version increment prevents lost updates under concurrent requests
    db.execute(
        update(User)
        .where(User.id == user.id)
        .values(
            password_hash=hash_password(new_pwd),
            must_change_password=False,
            token_version=User.token_version + 1,
            updated_at=utcnow(),
        )
    )
    db.commit()
    db.refresh(user)

    new_token = set_session_cookie(response, request, settings, user, remember=True)
    return {
        "ok": True,
        "user": serialize_user(user),
        "token": new_token,
        "message": "密码修改成功，旧登录会话已全部失效。",
    }


@router.patch("/profile")
def update_profile(
    body: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body.motto is not None:
        cleaned = re.sub(r"\s+", " ", body.motto).strip()
        user.motto = cleaned or "以零死亡为尺，以真本事为杖"
        user.updated_at = utcnow()
        db.commit()
    return {"ok": True, "user": serialize_user(user)}
