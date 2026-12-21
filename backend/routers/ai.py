"""DeepSeek AI proxy endpoints: /ai/status, /ai/invoke, /ai/evaluate.

Security & pedagogical invariants:
- BOTH /ai/invoke and /ai/evaluate require authenticated sessions (401 for anonymous).
- Unified server-side boundary guard enforces meditation (NO_AI_LOCKED) and qualification gate (GATE_LOCKED)
  using authoritative server chapter_progress columns; client flags may only tighten, never loosen.
- /ai/evaluate is strictly staff-only (teacher / industry), bound to an existing DB submission_id,
  and reads authoritative chapter_id, process_snapshot, and Ch4 reading records directly from DB.
- Async httpx upstream client never blocks FastAPI/uvicorn event loop.
- Never exposes API keys in responses or logs; never writes fake scores on upstream failure.
"""
from __future__ import annotations

import time
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.ai_service import (
    AiConfigCache,
    UpstreamHttpError,
    UpstreamQueueFullError,
    build_monkey_system_prompt,
    call_deepseek_chat_async,
    resolve_ai_config,
    sanitize_history,
)
from backend.assessment_engine import (
    build_eval_messages,
    has_authoritative_reading_record,
    load_rubric_schema,
    validate_ai_eval_reply,
)
from backend.config import Settings
from backend.deps import get_ai_cache, get_app_settings, get_current_user, get_db, require_roles
from backend.models import AiAuditLog, Assessment, ChapterProgress, ReadingRecord, Submission, User, utcnow
from backend.routers.assessments import _seat_to_review_dict, build_submission_assessment_record
from backend.routers.progress import (
    CH4_STANDARD_CODE,
    _serialize_reading,
    is_authoritative_gate_record,
    is_authoritative_sealed_gate,
)

router = APIRouter(prefix="/ai", tags=["ai"])


def _is_truthy_flag(val: Any) -> bool:
    if val is True:
        return True
    if isinstance(val, str) and val.strip().lower() == "true":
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


def _enforce_ai_boundaries(
    db: Session,
    *,
    user: User,
    chapter_id: Optional[int],
    payload: Dict[str, Any],
    action: str,
) -> Optional[JSONResponse]:
    """Unified server-authoritative guard for meditation & gate locks.

    Client-supplied flags (noAiActive, gateLocked) can only tighten protection;
    for students, server-side ChapterProgress.meditation_active and ChapterProgress.gate_passed
    are strictly enforced regardless of client payload.
    """
    # 1. Client-side tightening: meditation lock
    if _is_truthy_flag(payload.get("noAiActive")):
        _record_audit(db, user=user, action=action, chapter_id=chapter_id, status_code=403, blocked_reason="NO_AI_LOCKED")
        return JSONResponse(
            status_code=403,
            content={"ok": False, "error": "NO_AI_LOCKED", "message": "打坐禁字诀生效中，法器暂封。"},
        )

    # 2. Server-side meditation lock for students across ALL chapters
    if user.role == "student":
        rows = db.scalars(select(ChapterProgress).where(ChapterProgress.user_id == user.id)).all()
        for row in rows:
            med = row.meditation_data or {}
            if row.meditation_active or med.get("noAiActive") is True or (med.get("started") and not med.get("sealed")):
                _record_audit(db, user=user, action=action, chapter_id=chapter_id, status_code=403, blocked_reason="NO_AI_LOCKED")
                return JSONResponse(
                    status_code=403,
                    content={"ok": False, "error": "NO_AI_LOCKED", "message": "打坐禁字诀生效中，服务端已封缄老猴子法器。"},
                )

    # 3. Client-side tightening: gate lock
    if _is_truthy_flag(payload.get("gateLocked")):
        _record_audit(db, user=user, action=action, chapter_id=chapter_id, status_code=403, blocked_reason="GATE_LOCKED")
        return JSONResponse(
            status_code=403,
            content={"ok": False, "error": "GATE_LOCKED", "message": "资质门槛未通过，老猴子法器尚未启封。"},
        )

    # 4. Server-side qualification gate enforcement for students on /ai/invoke
    if user.role == "student" and action == "invoke":
        if chapter_id is None or chapter_id not in range(1, 7):
            _record_audit(db, user=user, action=action, chapter_id=chapter_id, status_code=403, blocked_reason="GATE_LOCKED")
            return JSONResponse(
                status_code=403,
                content={"ok": False, "error": "GATE_LOCKED", "message": "请先在对应关卡通过 5 题资质门槛核验后启封老猴子法器。"},
            )
        prog = db.scalar(
            select(ChapterProgress).where(
                ChapterProgress.user_id == user.id,
                ChapterProgress.chapter_id == chapter_id,
            )
        )
        if prog is None or not prog.gate_passed or not is_authoritative_gate_record(prog):
            _record_audit(db, user=user, action=action, chapter_id=chapter_id, status_code=403, blocked_reason="GATE_LOCKED")
            return JSONResponse(
                status_code=403,
                content={"ok": False, "error": "GATE_LOCKED", "message": f"服务端核验：尚未通过卷{chapter_id}资质门槛（≥3/5题），老猴子法器处于铜锁状态。"},
            )

    return None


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
        "keyStatus": cfg.key_status,
    }


@router.post("/invoke")
async def ai_invoke(
    request: Request,
    user: User = Depends(get_current_user),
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
        elif payload.get("chapterId") is not None:
            ch_id = int(payload.get("chapterId"))
    except (TypeError, ValueError):
        ch_id = None

    blocked = _enforce_ai_boundaries(db, user=user, chapter_id=ch_id, payload=payload, action="invoke")
    if blocked is not None:
        return blocked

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
        if cfg.key_status == "decrypt_failed_reenter_required":
            msg = "数据库 AI 密钥解密失败，需教师重新录入 API Key。"
        elif cfg.key_status == "env_key_url_mismatch":
            msg = "切换新 AI 地址后尚未配置对应的 API Key，已禁止发送默认环境兜底密钥。"
        else:
            msg = "服务端未配置 DeepSeek API Key。"
        return JSONResponse(
            status_code=503,
            content={"ok": False, "error": "NOT_CONFIGURED", "keyStatus": cfg.key_status, "message": msg},
        )

    system_prompt = build_monkey_system_prompt(ctx)
    history = sanitize_history(payload.get("history"), user_msg)
    messages = [{"role": "system", "content": system_prompt}, *history, {"role": "user", "content": user_msg}]

    try:
        reply, model_used, usage = await call_deepseek_chat_async(
            cfg.api_key,
            messages,
            base_url=cfg.base_url,
            model=cfg.chat_model,
            allowed_hosts=settings.ai_allowed_hosts,
            allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
            trust_env=settings.httpx_trust_env,
        )
    except UpstreamQueueFullError as exc:
        latency_ms = int((time.monotonic() - t0) * 1000)
        _record_audit(db, user=user, action="invoke", chapter_id=ch_id, status_code=503, blocked_reason="QUEUE_FULL", provider="deepseek", model=cfg.chat_model, latency_ms=latency_ms, prompt_preview=user_msg)
        return JSONResponse(status_code=503, content={"ok": False, "error": "AI_BUSY", "message": str(exc)})
    except UpstreamHttpError as exc:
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


def _prepare_authoritative_eval_context(
    db: Session,
    submission: Submission,
    *,
    supplement: str = "",
    rubric_version: Optional[str] = None,
) -> tuple[Dict[str, Any], Optional[Dict[str, Any]], Dict[str, Any], Dict[str, Any]]:
    """Assemble authoritative evidence strictly from DB for both manual and auto AI evaluation."""
    authoritative_process: Dict[str, Any] = dict(submission.process_snapshot or {})
    server_reading: Optional[Dict[str, Any]] = None

    prog_row = db.scalar(
        select(ChapterProgress).where(
            ChapterProgress.user_id == submission.user_id,
            ChapterProgress.chapter_id == submission.chapter_id,
        )
    )
    if submission.chapter_id in (2, 4, 6):
        sealed_q = authoritative_process.get("qualification")
        if not is_authoritative_sealed_gate(sealed_q):
            if is_authoritative_gate_record(prog_row):
                authoritative_process["qualification"] = prog_row.gate_data
            else:
                authoritative_process.pop("qualification", None)
    else:
        sealed_g = authoritative_process.get("gate")
        if not is_authoritative_sealed_gate(sealed_g):
            if is_authoritative_gate_record(prog_row):
                authoritative_process["gate"] = prog_row.gate_data
            else:
                authoritative_process.pop("gate", None)

    if submission.chapter_id == 4:
        # Strictly require an authoritative real server-verified reading snapshot sealed on submission.
        # Missing records and legacy synthesized empty snapshots stay None (pending) — NEVER mis-scored as 0!
        sealed_reading = authoritative_process.get("readStandard")
        if has_authoritative_reading_record(sealed_reading):
            server_reading = sealed_reading
            authoritative_process["readStandard"] = server_reading
        else:
            server_reading = None
            authoritative_process["readStandard"] = None

    schema = load_rubric_schema()
    eval_payload: Dict[str, Any] = {
        "version": rubric_version or schema["version"],
        "chapterId": int(submission.chapter_id),
        "process": authoritative_process,
        "supplement": str(supplement or "")[:20000],
    }
    return authoritative_process, server_reading, eval_payload, schema


def _upsert_ai_assessment(
    db: Session,
    *,
    submission: Submission,
    rubric_ver: str,
    items: Dict[str, Any],
    model_used: str,
    authoritative_process: Dict[str, Any],
    supplement: str = "",
    evaluator_user_id: Optional[int] = None,
) -> Dict[str, Any]:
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
    if existing:
        hist = list(existing.history or [])
        hist.append(_seat_to_review_dict(existing))
        existing.history = hist
        existing.status = "submitted"
        existing.items = items
        existing.evaluator_user_id = evaluator_user_id
        existing.evaluator_account = "deepseek"
        existing.evaluator_name = "DeepSeek"
        existing.ai_model = model_used
        existing.evidence_snapshot = authoritative_process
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
                evaluator_user_id=evaluator_user_id,
                evaluator_account="deepseek",
                evaluator_name="DeepSeek",
                ai_model=model_used,
                evidence_snapshot=authoritative_process,
                supplement_text=supplement,
                history=[],
                submitted_at=now,
            )
        )
    submission.ai_eval_status = "completed"
    submission.ai_eval_message = None
    db.commit()
    all_seats = db.scalars(
        select(Assessment).where(
            Assessment.submission_id == submission.id,
            Assessment.rubric_version == rubric_ver,
        )
    ).all()
    return build_submission_assessment_record(submission, all_seats, rubric_ver)


async def run_auto_ai_evaluation(
    submission_id: str,
    *,
    session_factory,
    settings: Settings,
    ai_cache: AiConfigCache,
) -> None:
    """Background task triggered after student submission commits. Never blocks submission or writes fake scores."""
    t0 = time.monotonic()
    ch_id: Optional[int] = None
    student_user: Optional[User] = None
    try:
        with session_factory() as db:
            submission = db.scalar(
                select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
            )
            if submission is None:
                return
            ch_id = int(submission.chapter_id)
            student_user = submission.user
            schema = load_rubric_schema()
            rubric_ver = schema["version"]

            # Avoid duplicate work if AI seat already evaluated
            existing_ai = db.scalar(
                select(Assessment).where(
                    Assessment.submission_id == submission.id,
                    Assessment.rubric_version == rubric_ver,
                    Assessment.seat == "ai",
                )
            )
            if existing_ai is not None:
                submission.ai_eval_status = "completed"
                submission.ai_eval_message = None
                db.commit()
                return

            cfg = resolve_ai_config(db, settings)
            if not cfg.enabled:
                submission.ai_eval_status = "disabled"
                submission.ai_eval_message = "教师已暂停平台 DeepSeek 服务，AI 评分暂为待评。"
                db.commit()
                return
            if not cfg.api_key:
                submission.ai_eval_status = "unconfigured"
                submission.ai_eval_message = "尚未配置 DeepSeek API Key，因此 AI 评分暂为待评。"
                db.commit()
                return

            authoritative_process, server_reading, eval_payload, _ = _prepare_authoritative_eval_context(
                db, submission, supplement="", rubric_version=rubric_ver
            )
            messages = build_eval_messages(eval_payload, server_reading=server_reading)
            submission.ai_eval_status = "running"
            submission.ai_eval_message = "正在执行 DeepSeek 自动循证评价…"
            db.commit()

            # Snapshot config values before releasing DB session during network I/O
            api_key = cfg.api_key
            base_url = cfg.base_url
            eval_model = cfg.eval_model

        # Perform upstream network call without holding a DB session open
        reply, model_used, _usage = await call_deepseek_chat_async(
            api_key,
            messages,
            base_url=base_url,
            model=eval_model,
            temperature=0.2,
            max_tokens=1600,
            timeout=60.0,
            allowed_hosts=settings.ai_allowed_hosts,
            allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
            trust_env=settings.httpx_trust_env,
        )
        items = validate_ai_eval_reply(reply, eval_payload, server_reading=server_reading)

        with session_factory() as db:
            submission = db.scalar(
                select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
            )
            if submission is None:
                return
            _upsert_ai_assessment(
                db,
                submission=submission,
                rubric_ver=rubric_ver,
                items=items,
                model_used=model_used,
                authoritative_process=authoritative_process,
                supplement="",
                evaluator_user_id=None,
            )
            _record_audit(
                db,
                user=submission.user,
                action="auto_evaluate",
                chapter_id=ch_id,
                status_code=200,
                provider="deepseek",
                model=model_used,
                latency_ms=int((time.monotonic() - t0) * 1000),
            )
    except Exception as exc:
        # Silently preserve pending state without writing fake scores or exposing secrets
        try:
            with session_factory() as db:
                submission = db.scalar(
                    select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
                )
                if submission is not None and submission.ai_eval_status != "completed":
                    submission.ai_eval_status = "failed"
                    if isinstance(exc, UpstreamQueueFullError):
                        submission.ai_eval_message = "AI 评价并发繁忙，已保留待评，可稍后由教师一键触发。"
                    elif isinstance(exc, UpstreamHttpError):
                        submission.ai_eval_message = f"DeepSeek 上游暂不可用（HTTP {exc.code}），已保留待评，可由教师手动触发重试。"
                    else:
                        submission.ai_eval_message = "自动 AI 评价暂未完成，已保留待评，可由教师一键触发重试。"
                    db.commit()
                    _record_audit(
                        db,
                        user=submission.user,
                        action="auto_evaluate",
                        chapter_id=ch_id,
                        status_code=502,
                        blocked_reason=type(exc).__name__[:64],
                        provider="deepseek",
                        latency_ms=int((time.monotonic() - t0) * 1000),
                    )
        except Exception:
            pass


@router.post("/evaluate")
async def ai_evaluate(
    request: Request,
    user: User = Depends(require_roles("teacher", "industry")),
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

    submission_id = str(payload.get("submissionId") or "").strip()
    if not submission_id:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "error": "MISSING_SUBMISSION_ID", "message": "正式 AI 循证评价必须绑定已存在的呈卷记录 submissionId。"},
        )

    submission = db.scalar(
        select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
    )
    if not submission:
        return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})

    # Reject if client tries to specify a different chapterId than the DB submission
    if payload.get("chapterId") is not None:
        try:
            if int(payload.get("chapterId")) != int(submission.chapter_id):
                return JSONResponse(
                    status_code=400,
                    content={"ok": False, "error": "CHAPTER_MISMATCH", "message": "请求卷次与数据库呈卷记录不一致。"},
                )
        except (TypeError, ValueError):
            return JSONResponse(status_code=400, content={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})

    blocked = _enforce_ai_boundaries(
        db,
        user=user,
        chapter_id=submission.chapter_id,
        payload=payload,
        action="evaluate",
    )
    if blocked is not None:
        return blocked

    authoritative_process, server_reading, eval_payload, schema = _prepare_authoritative_eval_context(
        db,
        submission,
        supplement=str(payload.get("supplement") or ""),
        rubric_version=payload.get("version") or None,
    )

    try:
        messages = build_eval_messages(eval_payload, server_reading=server_reading)
    except (ValueError, TypeError, KeyError) as exc:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "error": "INVALID_EVALUATION", "message": str(exc) or "量表版本、卷次或过程证据无效，请刷新并核对。"},
        )

    cfg = ai_cache.get(db, settings)
    if not cfg.enabled:
        return JSONResponse(status_code=503, content={"ok": False, "error": "AI_DISABLED", "message": "教师已暂停平台 DeepSeek 服务，AI 评价保持待评。"})
    if not cfg.api_key:
        if cfg.key_status == "decrypt_failed_reenter_required":
            msg = "数据库 AI 密钥解密失败，需教师重新录入 API Key，AI 评价保持待评。"
        elif cfg.key_status == "env_key_url_mismatch":
            msg = "切换新 AI 地址后尚未配置对应的 API Key，已拒绝使用环境兜底密钥，AI 评价保持待评。"
        else:
            msg = "服务端 DeepSeek 未配置，AI 评价保持待评。"
        return JSONResponse(status_code=503, content={"ok": False, "error": "NOT_CONFIGURED", "keyStatus": cfg.key_status, "message": msg})

    ch_id = int(submission.chapter_id)
    try:
        reply, model_used, _usage = await call_deepseek_chat_async(
            cfg.api_key,
            messages,
            base_url=cfg.base_url,
            model=cfg.eval_model,
            temperature=0.2,
            max_tokens=1600,
            timeout=60.0,
            allowed_hosts=settings.ai_allowed_hosts,
            allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
            trust_env=settings.httpx_trust_env,
        )
        items = validate_ai_eval_reply(reply, eval_payload, server_reading=server_reading)
    except UpstreamQueueFullError as exc:
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=503, blocked_reason="QUEUE_FULL", provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        return JSONResponse(status_code=503, content={"ok": False, "error": "AI_BUSY", "message": str(exc)})
    except UpstreamHttpError as exc:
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

    rubric_ver = schema["version"]
    saved_record = _upsert_ai_assessment(
        db,
        submission=submission,
        rubric_ver=rubric_ver,
        items=items,
        model_used=model_used,
        authoritative_process=authoritative_process,
        supplement=eval_payload["supplement"],
        evaluator_user_id=user.id,
    )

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
    return {
        "ok": True,
        "provider": "deepseek",
        "model": model_used,
        "items": items,
        "version": rubric_ver,
        "record": saved_record,
    }
