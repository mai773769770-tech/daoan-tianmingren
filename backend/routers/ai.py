"""DeepSeek AI proxy endpoints: /ai/status, /ai/invoke, /ai/evaluate.

- Enforces 403 hard lock for meditation (noAiActive) and qualification gate (gateLocked),
  both from request flags AND from server-side chapter_progress meditation lock when authenticated.
- Never exposes any API key in responses or logs.
- Persists AI evaluation seat into assessments table when submissionId is supplied.
- Never writes simulated/fake scores on upstream failure.
"""
from __future__ import annotations

import time
import urllib.error
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.ai_service import (
    AiConfigCache,
    build_monkey_system_prompt,
    call_deepseek_chat,
    sanitize_history,
)
from backend.assessment_engine import (
    build_eval_messages,
    load_rubric_schema,
    validate_ai_eval_reply,
)
from backend.config import Settings
from backend.deps import get_ai_cache, get_app_settings, get_db, get_optional_user
from backend.models import AiAuditLog, Assessment, ChapterProgress, ReadingRecord, Submission, User, utcnow
from backend.routers.assessments import _seat_to_review_dict, build_submission_assessment_record
from backend.routers.progress import CH4_STANDARD_CODE, _serialize_reading

router = APIRouter(prefix="/ai", tags=["ai"])


def _is_truthy_flag(val: Any) -> bool:
    if val is True:
        return True
    if isinstance(val, str) and val.strip().lower() == "true":
        return True
    return False


def _has_server_meditation_lock(db: Session, user: Optional[User]) -> bool:
    if user is None or user.role != "student":
        return False
    rows = db.scalars(select(ChapterProgress).where(ChapterProgress.user_id == user.id)).all()
    for row in rows:
        med = row.meditation_data or {}
        if med.get("noAiActive") is True or (med.get("started") and not med.get("sealed")):
            return True
    return False


def _record_audit(
    db: Session,
    *,
    user: Optional[User],
    action: str,
    chapter_id: Optional[int],
    status_code: int,
    blocked_reason: Optional[str] = None,
    provider: Optional[str] = None,
    model: Optional[str] = None,
    latency_ms: Optional[int] = None,
    prompt_preview: Optional[str] = None,
) -> None:
    try:
        db.add(
            AiAuditLog(
                user_id=user.id if user else None,
                account=user.account if user else "",
                role=user.role if user else "",
                action=action,
                chapter_id=chapter_id,
                status_code=status_code,
                blocked_reason=blocked_reason,
                provider=provider,
                model=model,
                latency_ms=latency_ms,
                prompt_preview=(prompt_preview or "")[:240] or None,
            )
        )
        db.commit()
    except Exception:
        db.rollback()


@router.get("/status")
def ai_status(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    cfg = ai_cache.get(db, settings)
    return {
        "ok": True,
        "configured": cfg.configured,
        "enabled": cfg.enabled,
        "provider": "deepseek",
        "model": cfg.chat_model,
        "evalModel": cfg.eval_model,
        "keySource": cfg.key_source,
    }


@router.post("/invoke")
async def ai_invoke(
    request: Request,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    t0 = time.monotonic()
    try:
        payload = await request.json()
    except Exception:
        return JSONResponse(status_code=400, content={"ok": False, "error": "INVALID_JSON", "message": "请求 JSON 格式错误。"})
    if not isinstance(payload, dict):
        return JSONResponse(status_code=400, content={"ok": False, "error": "INVALID_JSON", "message": "请求体必须为 JSON 对象。"})

    ctx = payload.get("context") if isinstance(payload.get("context"), dict) else {}
    ch_id = None
    try:
        if ctx.get("chapterId") is not None:
            ch_id = int(ctx.get("chapterId"))
    except (TypeError, ValueError):
        ch_id = None

    # 1. Server-side hard lock: Meditation / No-AI mode -> HTTP 403
    if _is_truthy_flag(payload.get("noAiActive")) or _has_server_meditation_lock(db, user):
        _record_audit(db, user=user, action="invoke", chapter_id=ch_id, status_code=403, blocked_reason="NO_AI_LOCKED")
        return JSONResponse(
            status_code=403,
            content={"ok": False, "error": "NO_AI_LOCKED", "message": "打坐禁字诀生效中，法器暂封。"},
        )

    # 2. Server-side hard lock: Qualification gate -> HTTP 403
    if _is_truthy_flag(payload.get("gateLocked")):
        _record_audit(db, user=user, action="invoke", chapter_id=ch_id, status_code=403, blocked_reason="GATE_LOCKED")
        return JSONResponse(
            status_code=403,
            content={"ok": False, "error": "GATE_LOCKED", "message": "资质门槛未通过，老猴子法器尚未启封。"},
        )

    user_msg = str(payload.get("message") or "").strip()
    if not user_msg:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "error": "EMPTY_MESSAGE", "message": "请输入要请教老猴子的问题或外文原句。"},
        )
    if len(user_msg) > 4000:
        user_msg = user_msg[:4000]

    cfg = ai_cache.get(db, settings)
    if not cfg.enabled:
        _record_audit(db, user=user, action="invoke", chapter_id=ch_id, status_code=503, blocked_reason="AI_DISABLED")
        return JSONResponse(
            status_code=503,
            content={"ok": False, "error": "AI_DISABLED", "message": "教师已暂停平台 DeepSeek 服务。"},
        )
    if not cfg.api_key:
        _record_audit(db, user=user, action="invoke", chapter_id=ch_id, status_code=503, blocked_reason="NOT_CONFIGURED")
        return JSONResponse(
            status_code=503,
            content={"ok": False, "error": "NOT_CONFIGURED", "message": "服务端未配置 DeepSeek API Key。"},
        )

    system_prompt = build_monkey_system_prompt(ctx)
    history = sanitize_history(payload.get("history"), user_msg)
    messages = [{"role": "system", "content": system_prompt}, *history, {"role": "user", "content": user_msg}]

    try:
        reply, model_used, usage = call_deepseek_chat(
            cfg.api_key,
            messages,
            base_url=cfg.base_url,
            model=cfg.chat_model,
        )
    except urllib.error.HTTPError as exc:
        latency_ms = int((time.monotonic() - t0) * 1000)
        _record_audit(db, user=user, action="invoke", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.chat_model, latency_ms=latency_ms, prompt_preview=user_msg)
        msg = {
            401: "DeepSeek 密钥无效或已失效，请检查服务端配置。",
            402: "DeepSeek 账户余额不足，请充值后重试。",
            429: "DeepSeek 请求较多，请稍后再试。",
        }.get(exc.code, "DeepSeek 推演暂时受阻，请稍后再试。")
        return JSONResponse(status_code=502, content={"ok": False, "error": "UPSTREAM_HTTP_ERROR", "status": exc.code, "message": msg})
    except Exception:
        latency_ms = int((time.monotonic() - t0) * 1000)
        _record_audit(db, user=user, action="invoke", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.chat_model, latency_ms=latency_ms, prompt_preview=user_msg)
        return JSONResponse(status_code=502, content={"ok": False, "error": "UPSTREAM_ERROR", "message": "DeepSeek 网络连通异常，请稍后再试。"})

    latency_ms = int((time.monotonic() - t0) * 1000)
    _record_audit(
        db,
        user=user,
        action="invoke",
        chapter_id=ch_id,
        status_code=200,
        provider="deepseek",
        model=model_used,
        latency_ms=latency_ms,
        prompt_preview=user_msg,
    )
    res_body: Dict[str, Any] = {
        "ok": True,
        "provider": "deepseek",
        "model": model_used,
        "reply": reply,
        "latencyMs": latency_ms,
    }
    if usage is not None:
        res_body["usage"] = usage
    return res_body


@router.post("/evaluate")
async def ai_evaluate(
    request: Request,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    t0 = time.monotonic()
    try:
        payload = await request.json()
    except Exception:
        return JSONResponse(status_code=400, content={"ok": False, "error": "INVALID_JSON", "message": "评价请求 JSON 格式错误。"})
    if not isinstance(payload, dict):
        return JSONResponse(status_code=400, content={"ok": False, "error": "INVALID_EVALUATION", "message": "评价请求必须为对象。"})

    if _is_truthy_flag(payload.get("noAiActive")) or _is_truthy_flag(payload.get("gateLocked")):
        _record_audit(db, user=user, action="evaluate", chapter_id=payload.get("chapterId") if isinstance(payload.get("chapterId"), int) else None, status_code=403, blocked_reason="NO_AI_LOCKED")
        return JSONResponse(
            status_code=403,
            content={"ok": False, "error": "NO_AI_LOCKED", "message": "独立环节或门槛封禁中，不调用AI。"},
        )

    submission_id = str(payload.get("submissionId") or "").strip() or None
    submission: Optional[Submission] = None
    server_reading: Optional[Dict[str, Any]] = None

    if submission_id:
        # When persisting to DB, enforce staff (teacher/industry) authorization
        if user is None:
            return JSONResponse(status_code=401, content={"ok": False, "error": "UNAUTHORIZED", "message": "请先以教师或行业导师身份登录。"})
        if user.role not in ("teacher", "industry"):
            return JSONResponse(status_code=403, content={"ok": False, "error": "FORBIDDEN", "message": "仅教师或行业导师可发起 AI 循证评价并写入成绩。"})
        submission = db.scalar(
            select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
        )
        if not submission:
            return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})
        # Use authoritative process snapshot from DB if client omitted process
        if not payload.get("process"):
            payload["process"] = submission.process_snapshot or {}
        if payload.get("chapterId") is None:
            payload["chapterId"] = submission.chapter_id
        if submission.chapter_id == 4:
            r_row = db.scalar(
                select(ReadingRecord).where(
                    ReadingRecord.user_id == submission.user_id,
                    ReadingRecord.chapter_id == 4,
                    ReadingRecord.standard_code == CH4_STANDARD_CODE,
                )
            )
            if r_row is not None:
                server_reading = _serialize_reading(r_row)

    try:
        messages = build_eval_messages(payload, server_reading=server_reading)
    except (ValueError, TypeError, KeyError) as exc:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "error": "INVALID_EVALUATION", "message": str(exc) or "量表版本、卷次或过程证据无效，请刷新并核对。"},
        )

    cfg = ai_cache.get(db, settings)
    if not cfg.enabled:
        return JSONResponse(status_code=503, content={"ok": False, "error": "AI_DISABLED", "message": "教师已暂停平台 DeepSeek 服务，AI 评价保持待评。"})
    if not cfg.api_key:
        return JSONResponse(status_code=503, content={"ok": False, "error": "NOT_CONFIGURED", "message": "服务端 DeepSeek 未配置，AI 评价保持待评。"})

    ch_id = int(payload["chapterId"])
    try:
        reply, model_used, _usage = call_deepseek_chat(
            cfg.api_key,
            messages,
            base_url=cfg.base_url,
            model=cfg.eval_model,
            temperature=0.2,
            max_tokens=1600,
            timeout=60,
        )
        items = validate_ai_eval_reply(reply, payload, server_reading=server_reading)
    except urllib.error.HTTPError as exc:
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        return JSONResponse(
            status_code=502,
            content={"ok": False, "error": "UPSTREAM_HTTP_ERROR", "status": exc.code, "message": "DeepSeek 评价服务暂不可用，原评分保持不变。"},
        )
    except (ValueError, TypeError, KeyError):
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        return JSONResponse(
            status_code=502,
            content={"ok": False, "error": "INVALID_AI_SCORES", "message": "AI 结果未通过逐项证据或分值校验，未保存，请重试。"},
        )
    except Exception:
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        return JSONResponse(
            status_code=502,
            content={"ok": False, "error": "UPSTREAM_ERROR", "message": "DeepSeek 评价连接异常，保持待评。"},
        )

    rubric_ver = load_rubric_schema()["version"]
    saved_record = None
    if submission is not None:
        now = utcnow()
        existing = db.scalar(
            select(Assessment).where(
                Assessment.user_id == submission.user_id,
                Assessment.chapter_id == submission.chapter_id,
                Assessment.submission_id == submission.id,
                Assessment.rubric_version == rubric_ver,
                Assessment.seat == "ai",
            )
        )
        supplement = str(payload.get("supplement") or "")[:20000]
        if existing:
            hist = list(existing.history or [])
            hist.append(_seat_to_review_dict(existing))
            existing.history = hist
            existing.status = "submitted"
            existing.items = items
            existing.evaluator_user_id = user.id if user else None
            existing.evaluator_account = "deepseek"
            existing.evaluator_name = "DeepSeek"
            existing.ai_model = model_used
            existing.evidence_snapshot = payload.get("process")
            existing.supplement_text = supplement
            existing.submitted_at = now
            existing.updated_at = now
        else:
            db.add(
                Assessment(
                    user_id=submission.user_id,
                    chapter_id=submission.chapter_id,
                    submission_id=submission.id,
                    submission_version=submission.version,
                    rubric_version=rubric_ver,
                    seat="ai",
                    status="submitted",
                    items=items,
                    reflection="",
                    evaluator_user_id=user.id if user else None,
                    evaluator_account="deepseek",
                    evaluator_name="DeepSeek",
                    ai_model=model_used,
                    evidence_snapshot=payload.get("process"),
                    supplement_text=supplement,
                    history=[],
                    submitted_at=now,
                )
            )
        db.commit()
        all_seats = db.scalars(
            select(Assessment).where(
                Assessment.submission_id == submission.id,
                Assessment.rubric_version == rubric_ver,
            )
        ).all()
        saved_record = build_submission_assessment_record(submission, all_seats, rubric_ver)

    _record_audit(
        db,
        user=user,
        action="evaluate",
        chapter_id=ch_id,
        status_code=200,
        provider="deepseek",
        model=model_used,
        latency_ms=int((time.monotonic() - t0) * 1000),
    )
    resp: Dict[str, Any] = {
        "ok": True,
        "provider": "deepseek",
        "model": model_used,
        "items": items,
        "version": rubric_ver,
    }
    if saved_record is not None:
        resp["record"] = saved_record
    return resp
