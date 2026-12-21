"""Authentication, rate limiting, & profile endpoints (separate student and staff login flows)."""
from __future__ import annotations

import re
import threading
import time
import unicodedata
from collections import deque
from typing import Deque, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, update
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
from backend.models import User, utcnow
from backend.security import hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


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


def _client_ip(request: Request) -> str:
    """Resolve client IP safely: trust X-Real-IP only when direct peer is a trusted loopback proxy."""
    direct_ip = str(request.client.host).strip() if (request.client and request.client.host) else ""
    if direct_ip in ("127.0.0.1", "::1", "localhost"):
        real_ip = (request.headers.get("x-real-ip") or "").strip()
        if real_ip:
            return real_ip[:64]
    return (direct_ip or "unknown")[:64]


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
    }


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
