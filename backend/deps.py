"""FastAPI shared dependencies: DB session, portal-scoped cookies/Bearer token, token_version, forced pwd change, RBAC."""
from __future__ import annotations

from typing import Callable, Generator, Optional

from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from backend.ai_service import AiConfigCache
from backend.config import Settings
from backend.models import User
from backend.security import sign_session_token, verify_session_token
from backend.storage import StorageBackend


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_storage(request: Request) -> StorageBackend:
    return request.app.state.storage


def get_ai_cache(request: Request) -> AiConfigCache:
    return request.app.state.ai_cache


def get_db(request: Request) -> Generator[Session, None, None]:
    db = request.app.state.session_factory()
    try:
        yield db
    finally:
        db.close()


def _portal_cookie_name(settings: Settings, portal: str) -> str:
    if portal in ("teacher", "staff", "industry"):
        return f"{settings.cookie_name}_staff"
    return f"{settings.cookie_name}_student"


def _request_portal(request: Request) -> str:
    raw = (request.headers.get("X-Daoan-Portal") or "").strip().lower()
    if raw in ("teacher", "staff"):
        return "staff"
    if raw == "student":
        return "student"
    return ""


def _role_matches_portal(role: str, portal: str) -> bool:
    if portal == "staff":
        return role in ("teacher", "industry")
    if portal == "student":
        return role == "student"
    return True


def _candidate_tokens(request: Request, settings: Settings) -> list[tuple[str, bool]]:
    """Return ordered list of (token, enforce_portal_role) candidates (strictly portal-scoped).

    When an explicit `Authorization: Bearer <token>` header is supplied, it is authoritative
    and never falls back to cookies (prevents revoked Bearer tokens from silently using another cookie).
    """
    portal = _request_portal(request)
    auth_header = request.headers.get("Authorization") or ""
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        return [(token, bool(portal))] if token else []

    candidates: list[tuple[str, bool]] = []
    staff_cookie = (request.cookies.get(_portal_cookie_name(settings, "staff")) or "").strip()
    student_cookie = (request.cookies.get(_portal_cookie_name(settings, "student")) or "").strip()

    if portal == "staff":
        if staff_cookie:
            candidates.append((staff_cookie, True))
    elif portal == "student":
        if student_cookie:
            candidates.append((student_cookie, True))
    else:
        for tok in (staff_cookie, student_cookie):
            if tok:
                candidates.append((tok, False))

    return candidates


def _authenticate_optional_user(
    request: Request,
    db: Session,
    settings: Settings,
) -> Optional[User]:
    portal = _request_portal(request)
    seen: set[str] = set()
    for token, enforce_portal in _candidate_tokens(request, settings):
        if token in seen:
            continue
        seen.add(token)
        payload = verify_session_token(token, settings.app_jwt_secret)
        if not payload or "uid" not in payload:
            continue
        user = db.get(User, int(payload["uid"]))
        if not user or not user.is_active:
            continue
        if payload.get("account") != user.account or payload.get("role") != user.role:
            continue
        # Enforce token_version match so password changes/resets/disables revoke all prior sessions immediately
        token_tv = payload.get("tv")
        if token_tv is None or int(token_tv) != int(user.token_version or 1):
            continue
        if enforce_portal and not _role_matches_portal(user.role, portal):
            continue
        return user
    return None


def get_optional_user(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
) -> Optional[User]:
    return _authenticate_optional_user(request, db, settings)


def get_current_user_allow_pwd_change(user: Optional[User] = Depends(get_optional_user)) -> User:
    """Authenticate active user while still allowing password-change/logout endpoints."""
    if user is None:
        raise HTTPException(
            status_code=401,
            detail={"ok": False, "error": "UNAUTHORIZED", "message": "请先登录账号。"},
        )
    return user


def get_current_user(user: User = Depends(get_current_user_allow_pwd_change)) -> User:
    """Authenticate active user AND enforce server-side mandatory first-login/reset password change."""
    if user.must_change_password:
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "error": "PASSWORD_CHANGE_REQUIRED",
                "message": "首次登录或密码已重置，请先修改密码后再继续使用平台。",
            },
        )
    return user


def require_roles(*allowed_roles: str) -> Callable:
    def _dep(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail={"ok": False, "error": "FORBIDDEN", "message": "当前角色无权执行此操作。"},
            )
        return user

    return _dep


def require_roles_no_session(*allowed_roles: str) -> Callable:
    """Authenticate and authorize using a short-lived DB session closed immediately before endpoint execution."""

    def _dep(request: Request, settings: Settings = Depends(get_app_settings)) -> User:
        with request.app.state.session_factory() as db:
            user = _authenticate_optional_user(request, db, settings)
            if user is None:
                raise HTTPException(
                    status_code=401,
                    detail={"ok": False, "error": "UNAUTHORIZED", "message": "请先登录账号。"},
                )
            if user.must_change_password:
                raise HTTPException(
                    status_code=403,
                    detail={
                        "ok": False,
                        "error": "PASSWORD_CHANGE_REQUIRED",
                        "message": "首次登录或密码已重置，请先修改密码后再继续使用平台。",
                    },
                )
            if user.role not in allowed_roles:
                raise HTTPException(
                    status_code=403,
                    detail={"ok": False, "error": "FORBIDDEN", "message": "当前角色无权执行此操作。"},
                )
            db.expunge(user)
            return user

    return _dep


def is_request_https(request: Request) -> bool:
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "http").split(",")[0].strip().lower()
    return proto == "https"


def set_session_cookie(
    response: Response,
    request: Request,
    settings: Settings,
    user: User,
    remember: bool = True,
) -> str:
    ttl = settings.session_ttl_seconds if remember else 12 * 3600
    token = sign_session_token(
        {
            "uid": user.id,
            "account": user.account,
            "role": user.role,
            "tv": int(user.token_version or 1),
        },
        settings.app_jwt_secret,
        ttl_seconds=ttl,
    )
    if settings.cookie_secure == "true":
        secure = True
    elif settings.cookie_secure == "false":
        secure = False
    else:
        secure = is_request_https(request)

    portal_cookie = _portal_cookie_name(settings, user.role)
    cookie_path = settings.cookie_path or "/"
    response.set_cookie(
        key=portal_cookie,
        value=token,
        max_age=ttl if remember else None,
        httponly=True,
        secure=secure,
        samesite=settings.cookie_samesite,
        path=cookie_path,
    )
    # Clean up any legacy shared cookie if present
    if settings.cookie_name in request.cookies:
        response.delete_cookie(
            key=settings.cookie_name,
            path=cookie_path,
            httponly=True,
            secure=secure,
            samesite=settings.cookie_samesite,
        )
    return token


def clear_session_cookie(response: Response, request: Request, settings: Settings) -> None:
    secure = True if settings.cookie_secure == "true" else (False if settings.cookie_secure == "false" else is_request_https(request))
    cookie_path = settings.cookie_path or "/"
    portal = _request_portal(request)
    cookie_names: list[str] = []
    if portal in ("staff", "student"):
        cookie_names.append(_portal_cookie_name(settings, portal))
        if settings.cookie_name in request.cookies:
            cookie_names.append(settings.cookie_name)
    else:
        cookie_names = [
            settings.cookie_name,
            _portal_cookie_name(settings, "staff"),
            _portal_cookie_name(settings, "student"),
        ]

    for cname in cookie_names:
        response.delete_cookie(
            key=cname,
            path=cookie_path,
            httponly=True,
            secure=secure,
            samesite=settings.cookie_samesite,
        )


def serialize_user(user: User) -> dict:
    role_label = {
        "student": "学生",
        "teacher": "任课教师",
        "industry": "行业导师",
    }.get(user.role, user.role)
    return {
        "id": user.id,
        "account": user.account,
        "accountId": f"stu_{user.account}" if user.role == "student" else user.account,
        "name": user.name,
        "role": user.role,
        # Frontend compatibility alias: teacher portal historically called industry 'mentor'
        "portalRole": "mentor" if user.role == "industry" else user.role,
        "roleLabel": role_label,
        "mustChangePassword": bool(user.must_change_password),
        "isActive": bool(user.is_active),
        "unlockAllChapters": bool(getattr(user, "unlock_all_chapters", False)),
        "motto": user.motto,
        "createdAt": user.created_at.isoformat() if user.created_at else None,
    }
