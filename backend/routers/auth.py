"""Authentication & profile endpoints (separate student and staff login flows)."""
from __future__ import annotations

import re
import unicodedata
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.config import Settings
from backend.deps import (
    clear_session_cookie,
    get_app_settings,
    get_current_user,
    get_db,
    get_optional_user,
    serialize_user,
    set_session_cookie,
)
from backend.models import User, utcnow
from backend.security import hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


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
    user = db.scalar(select(User).where(User.account == account, User.role == "student"))
    if not user or not user.is_active or user.name.strip() != name or not _verify_password_tolerant(password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail={"ok": False, "error": "INVALID_CREDENTIALS", "message": "学号、姓名或密码不匹配，请核对后重试。"},
        )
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
    user = db.scalar(select(User).where(User.account == account, User.role.in_(("teacher", "industry"))))
    if not user and cleaned != account:
        # Also allow exact case match in case custom staff account has lowercase
        user = db.scalar(select(User).where(User.account == cleaned, User.role.in_(("teacher", "industry"))))
    if not user or not user.is_active or not _verify_password_tolerant(password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail={"ok": False, "error": "INVALID_CREDENTIALS", "message": "账号或登录口令有误，请核对工作台凭证。"},
        )
    token = set_session_cookie(response, request, settings, user, remember=remember)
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
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(body.old_password, user.password_hash):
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
    if new_pwd == body.old_password:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "SAME_PASSWORD", "message": "新密码不能与原密码相同。"},
        )
    user.password_hash = hash_password(new_pwd)
    user.must_change_password = False
    user.updated_at = utcnow()
    db.commit()
    return {"ok": True, "user": serialize_user(user), "message": "密码修改成功。"}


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
