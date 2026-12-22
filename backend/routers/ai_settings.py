"""Teacher-only DeepSeek configuration endpoints (strictly 403 for student & industry)."""
from __future__ import annotations

import asyncio
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.ai_service import (
    AiConfigCache,
    test_deepseek_connectivity_async,
    validate_upstream_base_url_async,
)
from backend.config import DEFAULT_CHAT_MODEL, DEFAULT_EVAL_MODEL, Settings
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
            "recommendedChatModel": DEFAULT_CHAT_MODEL,
            "recommendedEvalModel": DEFAULT_EVAL_MODEL,
            "configured": cfg.configured,
            "hasDbKey": cfg.has_db_key,
            "hasEnvFallback": cfg.has_env_fallback,
            "keySource": cfg.key_source,
            "keyStatus": cfg.key_status,
            "envBoundBaseUrl": cfg.env_bound_base_url,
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
async def update_ai_settings(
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
        cleaned_url = body.base_url.strip().rstrip("/") or settings.deepseek_default_base_url
        try:
            safe_url = await validate_upstream_base_url_async(
                cleaned_url,
                allowed_hosts=settings.ai_allowed_hosts,
                check_dns=True,
                allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                timeout=10.0,
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail={"ok": False, "error": "INVALID_URL", "message": str(exc)},
            )
        except asyncio.TimeoutError:
            raise HTTPException(
                status_code=504,
                detail={"ok": False, "error": "DNS_TIMEOUT", "message": "上游域名 DNS 解析超时，请稍后重试。"},
            )
        # Strict URL-credential binding: changing base_url MUST provide a matching new api_key (paired update).
        # Never reuse an existing DB key or silently send an env fallback key to a new host!
        old_url = (row.base_url or settings.deepseek_default_base_url).strip().rstrip("/")
        has_new_key = bool(body.api_key and body.api_key.strip())
        if safe_url != old_url and (body.clear_api_key or not has_new_key):
            raise HTTPException(
                status_code=400,
                detail={
                    "ok": False,
                    "error": "KEY_REQUIRED_FOR_NEW_URL",
                    "message": "切换 API Base URL 时必须同时配置对应的新 API Key（成对更新 base_url 与 api_key），禁止保留旧密钥或复用环境兜底密钥。",
                },
            )
        row.base_url = safe_url

    if body.chat_model is not None:
        row.chat_model = body.chat_model.strip() or settings.deepseek_default_chat_model

    if body.eval_model is not None:
        row.eval_model = body.eval_model.strip() or settings.deepseek_default_eval_model

    if body.clear_api_key:
        row.encrypted_api_key = None
    elif body.api_key is not None and body.api_key.strip():
        row.encrypted_api_key = encrypt_secret(body.api_key.strip(), settings.ai_settings_encryption_key)
    # Empty api_key string preserves existing encrypted_api_key only when base_url is unchanged

    row.updated_by_id = teacher.id
    row.updated_by_account = teacher.account
    row.updated_at = utcnow()
    db.commit()

    # Hot-refresh local worker cache immediately (other workers pick up updated_at on next request)
    ai_cache.invalidate()
    cfg = ai_cache.get(db, settings)
    return {**_format_settings_response(cfg), "message": "DeepSeek 配置已加密保存并即时生效。"}


@router.post("/test")
async def test_ai_settings(
    body: Optional[TestAiSettingsRequest] = None,
    teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    cfg = ai_cache.get(db, settings)
    provided_url = (body.base_url.strip().rstrip("/") if (body and body.base_url and body.base_url.strip()) else "")
    provided_key = (body.api_key.strip() if (body and body.api_key and body.api_key.strip()) else "")
    candidate_url = provided_url or cfg.base_url
    candidate_model = (body.chat_model.strip() if (body and body.chat_model and body.chat_model.strip()) else cfg.chat_model)

    # Validate outbound URL (SSRF / HTTPS / allowlist / non-blocking DNS)
    try:
        safe_url = await validate_upstream_base_url_async(
            candidate_url,
            allowed_hosts=settings.ai_allowed_hosts,
            check_dns=True,
            allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
            timeout=10.0,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_URL", "message": str(exc)},
        )
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=504,
            detail={"ok": False, "error": "DNS_TIMEOUT", "message": "上游域名 DNS 解析超时，请稍后重试。"},
        )

    # Critical guard: NEVER reuse stored or env API key to probe a different URL!
    if provided_url and safe_url != cfg.base_url.rstrip("/") and not provided_key:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "KEY_REQUIRED_FOR_NEW_URL",
                "message": "测试新的 API Base URL 时必须显式提供对应的新 API Key，禁止复用旧密钥或环境兜底密钥向新地址发起请求。",
            },
        )

    if not provided_key and cfg.key_status == "decrypt_failed_reenter_required":
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "DECRYPT_FAILED",
                "keyStatus": "decrypt_failed_reenter_required",
                "message": "数据库已存 API Key 解密失败（可能已轮换加密密钥），请重新录入 API Key 后再测试。",
            },
        )
    if not provided_key and cfg.key_status == "env_key_url_mismatch":
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "KEY_REQUIRED_FOR_NEW_URL",
                "keyStatus": "env_key_url_mismatch",
                "message": "切换新地址必须同时配置对应的 API Key，服务端禁止将默认环境兜底密钥发送给其他网关地址。",
            },
        )

    candidate_key = provided_key or cfg.api_key or ""
    result = await test_deepseek_connectivity_async(
        candidate_key,
        safe_url,
        candidate_model,
        allowed_hosts=settings.ai_allowed_hosts,
        allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
        trust_env=settings.httpx_trust_env,
    )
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
