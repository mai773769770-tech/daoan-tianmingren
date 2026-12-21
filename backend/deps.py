"""FastAPI shared dependencies: DB session, auth cookies/Bearer token, RBAC."""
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


def _extract_token(request: Request, settings: Settings) -> Optional[str]:
    auth_header = request.headers.get("Authorization") or ""
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            return token
    cookie_val = request.cookies.get(settings.cookie_name)
    if cookie_val:
        return cookie_val.strip()
    return None


def get_optional_user(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
) -> Optional[User]:
    token = _extract_token(request, settings)
    if not token:
        return None
    payload = verify_session_token(token, settings.app_secret_key)
    if not payload or "uid" not in payload:
        return None
    user = db.get(User, int(payload["uid"]))
    if not user or not user.is_active:
        return None
    return user


def get_current_user(user: Optional[User] = Depends(get_optional_user)) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail={"ok": False, "error": "UNAUTHORIZED", "message": "请先登录账号。"})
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
        {"uid": user.id, "account": user.account, "role": user.role},
        settings.app_secret_key,
        ttl_seconds=ttl,
    )
    if settings.cookie_secure == "true":
        secure = True
    elif settings.cookie_secure == "false":
        secure = False
    else:
        secure = is_request_https(request)

    response.set_cookie(
        key=settings.cookie_name,
        value=token,
        max_age=ttl if remember else None,
        httponly=True,
        secure=secure,
        samesite=settings.cookie_samesite,
        path="/",
    )
    return token


def clear_session_cookie(response: Response, request: Request, settings: Settings) -> None:
    secure = True if settings.cookie_secure == "true" else (False if settings.cookie_secure == "false" else is_request_https(request))
    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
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
        "motto": user.motto,
        "createdAt": user.created_at.isoformat() if user.created_at else None,
    }
