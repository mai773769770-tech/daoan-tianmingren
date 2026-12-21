"""Teacher-only DeepSeek configuration endpoints (strictly 403 for student & industry)."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.ai_service import AiConfigCache, test_deepseek_connectivity
from backend.config import Settings
from backend.deps import get_ai_cache, get_app_settings, get_db, require_roles
from backend.models import AiAuditLog, AiSetting, User, utcnow
from backend.security import encrypt_secret

router = APIRouter(prefix="/settings/ai", tags=["ai-settings"])


class UpdateAiSettingsRequest(BaseModel):
    enabled: Optional[bool] = None
    base_url: Optional[str] = Field(None, max_length=255)
    api_key: Optional[str] = Field(None, max_length=512)
    clear_api_key: bool = False
    chat_model: Optional[str] = Field(None, max_length=100)
    eval_model: Optional[str] = Field(None, max_length=100)


class TestAiSettingsRequest(BaseModel):
    base_url: Optional[str] = Field(None, max_length=255)
    api_key: Optional[str] = Field(None, max_length=512)
    chat_model: Optional[str] = Field(None, max_length=100)


def _format_settings_response(cfg) -> dict:
    return {
        "ok": True,
        "settings": {
            "enabled": cfg.enabled,
            "baseUrl": cfg.base_url,
            "chatModel": cfg.chat_model,
            "evalModel": cfg.eval_model,
            "configured": cfg.configured,
            "hasDbKey": cfg.has_db_key,
            "hasEnvFallback": cfg.has_env_fallback,
            "keySource": cfg.key_source,
            "maskedKey": cfg.masked_key,
            "updatedAt": cfg.updated_at,
            "updatedBy": cfg.updated_by_account,
        },
    }


@router.get("")
def get_ai_settings(
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    cfg = ai_cache.get(db, settings)
    return _format_settings_response(cfg)


@router.put("")
def update_ai_settings(
    body: UpdateAiSettingsRequest,
    teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    row = db.get(AiSetting, 1)
    if row is None:
        row = AiSetting(
            id=1,
            enabled=True,
            base_url=settings.deepseek_default_base_url,
            chat_model=settings.deepseek_default_chat_model,
            eval_model=settings.deepseek_default_eval_model,
        )
        db.add(row)

    if body.enabled is not None:
        row.enabled = bool(body.enabled)

    if body.base_url is not None:
        cleaned_url = body.base_url.strip().rstrip("/")
        if cleaned_url and not cleaned_url.startswith(("http://", "https://")):
            raise HTTPException(
                status_code=400,
                detail={"ok": False, "error": "INVALID_URL", "message": "API Base URL 必须以 https:// 或 http:// 开头。"},
            )
        row.base_url = cleaned_url or settings.deepseek_default_base_url

    if body.chat_model is not None:
        row.chat_model = body.chat_model.strip() or settings.deepseek_default_chat_model

    if body.eval_model is not None:
        row.eval_model = body.eval_model.strip() or settings.deepseek_default_eval_model

    if body.clear_api_key:
        row.encrypted_api_key = None
    elif body.api_key is not None and body.api_key.strip():
        row.encrypted_api_key = encrypt_secret(body.api_key.strip(), settings.app_secret_key)
    # Empty api_key string preserves existing encrypted_api_key without overwriting

    row.updated_by_id = teacher.id
    row.updated_by_account = teacher.account
    row.updated_at = utcnow()
    db.commit()

    # Hot-refresh runtime cache immediately
    ai_cache.invalidate()
    cfg = ai_cache.get(db, settings)
    return {**_format_settings_response(cfg), "message": "DeepSeek 配置已加密保存并即时生效。"}


@router.post("/test")
def test_ai_settings(
    body: Optional[TestAiSettingsRequest] = None,
    teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    cfg = ai_cache.get(db, settings)
    candidate_key = (body.api_key.strip() if (body and body.api_key and body.api_key.strip()) else cfg.api_key)
    candidate_url = (body.base_url.strip().rstrip("/") if (body and body.base_url and body.base_url.strip()) else cfg.base_url)
    candidate_model = (body.chat_model.strip() if (body and body.chat_model and body.chat_model.strip()) else cfg.chat_model)

    result = test_deepseek_connectivity(candidate_key, candidate_url, candidate_model)
    try:
        db.add(
            AiAuditLog(
                user_id=teacher.id,
                account=teacher.account,
                role=teacher.role,
                action="test",
                status_code=200 if result.get("ok") else 502,
                provider="deepseek",
                model=result.get("model") or candidate_model,
                latency_ms=result.get("latency_ms"),
            )
        )
        db.commit()
    except Exception:
        db.rollback()
    return result
