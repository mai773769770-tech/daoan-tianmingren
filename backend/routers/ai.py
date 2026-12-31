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

import asyncio
import copy
import logging
import threading
import time
import uuid
from datetime import timedelta
from types import SimpleNamespace
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session, joinedload
from starlette.concurrency import run_in_threadpool

from backend.ai_service import (
    AiConfigCache,
    UpstreamHttpError,
    UpstreamQueueFullError,
    build_monkey_system_prompt,
    call_deepseek_chat_async,
    is_response_format_unsupported_http400,
    is_vision_unsupported_http400,
    messages_have_image_parts,
    model_supports_vision,
    resolve_ai_config,
    sanitize_history,
)
from backend.assessment_engine import (
    build_deterministic_ai_seat_items,
    build_eval_messages,
    compute_deterministic_items,
    has_authoritative_reading_record,
    items_for,
    load_rubric_schema,
    subjective_process_items_for,
    validate_ai_eval_reply,
)
from backend.config import Settings
from backend.deps import (
    get_ai_cache,
    get_app_settings,
    get_current_user,
    get_db,
    get_storage,
    require_roles_no_session,
)
from backend.evidence_builder import (
    build_ch5_chart_meta_notes,
    build_structured_evidence,
    summarize_platform_ai_audit,
)
from backend.file_extractor import (
    apply_vision_statuses_to_summaries,
    extract_submission_files,
    prepare_vision_images,
)
from backend.models import AiAuditLog, Assessment, ChapterProgress, ReadingRecord, Submission, User, utcnow
from backend.routers.assessments import _seat_to_review_dict, build_submission_assessment_record
from backend.routers.progress import (
    CH4_STANDARD_CODE,
    _serialize_reading,
    is_authoritative_gate_record,
    is_authoritative_sealed_gate,
)
from backend.storage import StorageBackend

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/ai", tags=["ai"])

# Bounded off-loop attachment/image extraction concurrency & timeout (2c2g safety)
_EXTRACT_MAX_CONCURRENCY = 2
_EXTRACT_TIMEOUT_SECONDS = 12.0
_EXTRACT_SEM_LOCK = threading.Lock()
_EXTRACT_SEMAPHORES: Dict[int, asyncio.Semaphore] = {}

# Stale running lease threshold (covers extraction + main call + repair retry) & orphaned queued recovery threshold
AI_EVAL_STALE_SECONDS = 360
AI_EVAL_ORPHAN_QUEUED_SECONDS = 60
AI_EVAL_RECOVERY_INTERVAL_SECONDS = 120
AI_EVAL_MAX_TOKENS = 3072


def _get_extract_semaphore() -> asyncio.Semaphore:
    loop = asyncio.get_running_loop()
    lid = id(loop)
    with _EXTRACT_SEM_LOCK:
        sem = _EXTRACT_SEMAPHORES.get(lid)
        if sem is None:
            sem = asyncio.Semaphore(_EXTRACT_MAX_CONCURRENCY)
            _EXTRACT_SEMAPHORES[lid] = sem
            if len(_EXTRACT_SEMAPHORES) > 32:
                for k in list(_EXTRACT_SEMAPHORES.keys())[:-16]:
                    _EXTRACT_SEMAPHORES.pop(k, None)
        return sem


def _is_truthy_flag(val: Any) -> bool:
    if val is True:
        return True
    if isinstance(val, str) and val.strip().lower() == "true":
        return True
    return False


def _record_audit(
    db: Session,
    *,
    user: Optional[User] = None,
    user_id: Optional[int] = None,
    user_account: Optional[str] = None,
    user_role: Optional[str] = None,
    action: str,
    chapter_id: Optional[int],
    status_code: int,
    blocked_reason: Optional[str] = None,
    provider: Optional[str] = None,
    model: Optional[str] = None,
    latency_ms: Optional[int] = None,
    prompt_preview: Optional[str] = None,
) -> str:
    """Persist an AI audit log entry while strictly classifying outcomes.

    Returns one of:
    - "written": audit row committed
    - "user_deleted": student row no longer exists under FOR UPDATE lock (caller should treat as 401/cancelled)
    - "db_error": transient/other DB error while user still exists (logged, never misclassified as 401)
    """
    # Extract plain Python primitives BEFORE any DB operations or rollback() (prevents ObjectDeletedError)
    uid = int(user_id) if user_id is not None else (int(user.id) if user is not None else None)
    u_account = user_account if user_account is not None else (str(user.account) if user is not None else "")
    u_role = user_role if user_role is not None else (str(user.role) if user is not None else "")

    if uid is not None and u_role == "student":
        try:
            locked_uid = db.scalar(select(User.id).where(User.id == uid).with_for_update())
        except Exception:
            db.rollback()
            logger.exception("Failed to acquire student row lock for AI audit log uid=%s action=%s", uid, action)
            return "db_error"
        if locked_uid is None:
            db.rollback()
            return "user_deleted"

    try:
        db.add(
            AiAuditLog(
                user_id=uid,
                account=u_account,
                role=u_role,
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
        return "written"
    except Exception:
        db.rollback()
        logger.exception("Failed to persist AI audit log uid=%s action=%s", uid, action)
        return "db_error"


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
    u_role = str(user.role)

    def _audit_or_401(status_code: int, blocked_reason: str, fallback: JSONResponse) -> JSONResponse:
        audit_res = _record_audit(
            db,
            user=user,
            action=action,
            chapter_id=chapter_id,
            status_code=status_code,
            blocked_reason=blocked_reason,
        )
        if u_role == "student" and audit_res == "user_deleted":
            return JSONResponse(
                status_code=401,
                content={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"},
            )
        return fallback

    # 1. Client-side tightening: meditation lock
    if _is_truthy_flag(payload.get("noAiActive")):
        return _audit_or_401(
            403,
            "NO_AI_LOCKED",
            JSONResponse(
                status_code=403,
                content={"ok": False, "error": "NO_AI_LOCKED", "message": "打坐禁字诀生效中，法器暂封。"},
            ),
        )

    # 2. Server-side meditation & Ch6 solemn/soul-write lock for students across ALL chapters
    if u_role == "student":
        rows = db.scalars(select(ChapterProgress).where(ChapterProgress.user_id == user.id)).all()
        for row in rows:
            med = row.meditation_data or {}
            if (
                row.meditation_active
                or med.get("noAiActive") is True
                or (med.get("started") and not med.get("sealed"))
                or med.get("ch6NoAiActive") is True
                or med.get("ch6NoAiMode") in ("ch6_solemn", "ch6_soul_write")
            ):
                ch6_mode = med.get("ch6NoAiMode")
                msg = (
                    "卷六铸安魂（三十秒肃穆 / 独立结语）期间，服务端已封缄老猴子法器。"
                    if ch6_mode in ("ch6_solemn", "ch6_soul_write") or med.get("ch6NoAiActive") is True
                    else "打坐禁字诀生效中，服务端已封缄老猴子法器。"
                )
                return _audit_or_401(
                    403,
                    "NO_AI_LOCKED",
                    JSONResponse(
                        status_code=403,
                        content={"ok": False, "error": "NO_AI_LOCKED", "message": msg},
                    ),
                )

    # 3. Client-side tightening: gate lock
    if _is_truthy_flag(payload.get("gateLocked")):
        return _audit_or_401(
            403,
            "GATE_LOCKED",
            JSONResponse(
                status_code=403,
                content={"ok": False, "error": "GATE_LOCKED", "message": "资质门槛未通过，老猴子法器尚未启封。"},
            ),
        )

    # 4. Server-side qualification gate enforcement for students on /ai/invoke
    if u_role == "student" and action == "invoke":
        if chapter_id is None or chapter_id not in range(1, 7):
            return _audit_or_401(
                403,
                "GATE_LOCKED",
                JSONResponse(
                    status_code=403,
                    content={"ok": False, "error": "GATE_LOCKED", "message": "请先在对应关卡通过 5 题资质门槛核验后启封老猴子法器。"},
                ),
            )
        prog = db.scalar(
            select(ChapterProgress).where(
                ChapterProgress.user_id == user.id,
                ChapterProgress.chapter_id == chapter_id,
            )
        )
        if prog is None or not prog.gate_passed or not is_authoritative_gate_record(prog):
            return _audit_or_401(
                403,
                "GATE_LOCKED",
                JSONResponse(
                    status_code=403,
                    content={"ok": False, "error": "GATE_LOCKED", "message": f"服务端核验：尚未通过卷{chapter_id}资质门槛（答对 ≥ 3 题解锁老猴子，每题 2 分），老猴子法器处于铜锁状态。"},
                ),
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
    user: User = Depends(require_roles_no_session("student", "teacher", "industry")),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    t0 = time.monotonic()
    # Extract plain Python user attributes up front so no DB rollback can ever touch an ORM instance
    uid = int(user.id)
    u_account = str(user.account)
    u_role = str(user.role)
    session_factory = request.app.state.session_factory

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

    def _preflight_phase():
        with session_factory() as db:
            blocked_resp = _enforce_ai_boundaries(db, user=user, chapter_id=ch_id, payload=payload, action="invoke")
            if blocked_resp is not None:
                return blocked_resp, None, None
            user_msg_local = str(payload.get("message") or "").strip()
            if not user_msg_local:
                return (
                    JSONResponse(
                        status_code=400,
                        content={"ok": False, "error": "EMPTY_MESSAGE", "message": "请输入要请教老猴子的问题或外文原句。"},
                    ),
                    None,
                    None,
                )
            if len(user_msg_local) > 4000:
                user_msg_local = user_msg_local[:4000]

            cfg_local = ai_cache.get(db, settings)
            if not cfg_local.enabled:
                audit_res = _record_audit(
                    db,
                    user_id=uid,
                    user_account=u_account,
                    user_role=u_role,
                    action="invoke",
                    chapter_id=ch_id,
                    status_code=503,
                    blocked_reason="AI_DISABLED",
                )
                if u_role == "student" and audit_res == "user_deleted":
                    return (
                        JSONResponse(
                            status_code=401,
                            content={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"},
                        ),
                        None,
                        None,
                    )
                return (
                    JSONResponse(
                        status_code=503,
                        content={"ok": False, "error": "AI_DISABLED", "message": "教师已暂停平台 DeepSeek 服务。"},
                    ),
                    None,
                    None,
                )
            if not cfg_local.api_key:
                audit_res = _record_audit(
                    db,
                    user_id=uid,
                    user_account=u_account,
                    user_role=u_role,
                    action="invoke",
                    chapter_id=ch_id,
                    status_code=503,
                    blocked_reason="NOT_CONFIGURED",
                )
                if u_role == "student" and audit_res == "user_deleted":
                    return (
                        JSONResponse(
                            status_code=401,
                            content={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"},
                        ),
                        None,
                        None,
                    )
                if cfg_local.key_status == "decrypt_failed_reenter_required":
                    msg_local = "数据库 AI 密钥解密失败，需教师重新录入 API Key。"
                elif cfg_local.key_status == "env_key_url_mismatch":
                    msg_local = "切换新 AI 地址后尚未配置对应的 API Key，已禁止发送默认环境兜底密钥。"
                else:
                    msg_local = "服务端未配置 DeepSeek API Key。"
                return (
                    JSONResponse(
                        status_code=503,
                        content={"ok": False, "error": "NOT_CONFIGURED", "keyStatus": cfg_local.key_status, "message": msg_local},
                    ),
                    None,
                    None,
                )
            return None, user_msg_local, cfg_local

    early_resp, user_msg, cfg = await run_in_threadpool(_preflight_phase)
    if early_resp is not None:
        return early_resp

    system_prompt = build_monkey_system_prompt(ctx)
    history = sanitize_history(payload.get("history"), user_msg)
    messages = [{"role": "system", "content": system_prompt}, *history, {"role": "user", "content": user_msg}]

    def _write_invoke_audit(
        *,
        status_code: int,
        blocked_reason: Optional[str] = None,
        model: Optional[str] = None,
        latency_ms: int,
    ) -> str:
        with session_factory() as db:
            return _record_audit(
                db,
                user_id=uid,
                user_account=u_account,
                user_role=u_role,
                action="invoke",
                chapter_id=ch_id,
                status_code=status_code,
                blocked_reason=blocked_reason,
                provider="deepseek",
                model=model,
                latency_ms=latency_ms,
                prompt_preview=user_msg,
            )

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
        audit_res = await run_in_threadpool(
            _write_invoke_audit,
            status_code=503,
            blocked_reason="QUEUE_FULL",
            model=cfg.chat_model,
            latency_ms=latency_ms,
        )
        if u_role == "student" and audit_res == "user_deleted":
            return JSONResponse(status_code=401, content={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"})
        return JSONResponse(status_code=503, content={"ok": False, "error": "AI_BUSY", "message": str(exc)})
    except UpstreamHttpError as exc:
        latency_ms = int((time.monotonic() - t0) * 1000)
        audit_res = await run_in_threadpool(
            _write_invoke_audit,
            status_code=502,
            model=cfg.chat_model,
            latency_ms=latency_ms,
        )
        if u_role == "student" and audit_res == "user_deleted":
            return JSONResponse(status_code=401, content={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"})
        msg = {
            401: "DeepSeek 密钥无效或已失效，请检查服务端配置。",
            402: "DeepSeek 账户余额不足，请充值后重试。",
            429: "DeepSeek 请求较多，请稍后再试。",
        }.get(exc.code, "DeepSeek 推演暂时受阻，请稍后再试。")
        return JSONResponse(status_code=502, content={"ok": False, "error": "UPSTREAM_HTTP_ERROR", "status": exc.code, "message": msg})
    except Exception:
        latency_ms = int((time.monotonic() - t0) * 1000)
        audit_res = await run_in_threadpool(
            _write_invoke_audit,
            status_code=502,
            model=cfg.chat_model,
            latency_ms=latency_ms,
        )
        if u_role == "student" and audit_res == "user_deleted":
            return JSONResponse(status_code=401, content={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"})
        return JSONResponse(status_code=502, content={"ok": False, "error": "UPSTREAM_ERROR", "message": "DeepSeek 网络连通异常，请稍后再试。"})

    latency_ms = int((time.monotonic() - t0) * 1000)
    audit_res = await run_in_threadpool(
        _write_invoke_audit,
        status_code=200,
        model=model_used,
        latency_ms=latency_ms,
    )
    if u_role == "student" and audit_res == "user_deleted":
        return JSONResponse(
            status_code=401,
            content={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"},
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


def _freeze_bound_files(files: List[Any]) -> List[SimpleNamespace]:
    """Detach lightweight file metadata from ORM rows before releasing DB session or offloading to threads."""
    return [
        SimpleNamespace(
            id=str(getattr(f, "id", "") or ""),
            original_name=str(getattr(f, "original_name", "") or "未命名附件"),
            kind=str(getattr(f, "kind", "") or "attachment"),
            size_bytes=int(getattr(f, "size_bytes", 0) or 0),
            sha256=str(getattr(f, "sha256", "") or ""),
            storage_key=str(getattr(f, "storage_key", "") or ""),
            chapter_id=int(getattr(f, "chapter_id", 0) or 0),
        )
        for f in (files or [])
    ]


def _freeze_progress_snapshot(prog_row: Optional[ChapterProgress]) -> Optional[SimpleNamespace]:
    if prog_row is None:
        return None
    return SimpleNamespace(
        meditation_active=bool(prog_row.meditation_active),
        meditation_started_at=prog_row.meditation_started_at,
        meditation_sealed_at=prog_row.meditation_sealed_at,
        meditation_data=copy.deepcopy(prog_row.meditation_data or {}),
    )


def _load_db_eval_inputs(
    db: Session,
    submission: Submission,
    *,
    supplement: str = "",
    rubric_version: Optional[str] = None,
) -> Dict[str, Any]:
    """Load and freeze ALL database-backed evidence inputs so the DB session can close before extraction & HTTP."""
    authoritative_process: Dict[str, Any] = copy.deepcopy(submission.process_snapshot or {})
    server_reading: Optional[Dict[str, Any]] = None
    gate_source = "sealed"
    chapter_id = int(submission.chapter_id)

    prog_row = db.scalar(
        select(ChapterProgress).where(
            ChapterProgress.user_id == submission.user_id,
            ChapterProgress.chapter_id == chapter_id,
        )
    )
    if chapter_id in (2, 4, 6):
        sealed_q = authoritative_process.get("qualification")
        if is_authoritative_sealed_gate(sealed_q):
            authoritative_process["qualPassed"] = bool(sealed_q.get("passed"))
            gate_source = "sealed"
        elif is_authoritative_gate_record(prog_row) and prog_row is not None:
            authoritative_process["qualification"] = dict(prog_row.gate_data or {})
            authoritative_process["qualPassed"] = bool(prog_row.gate_passed)
            gate_source = "remedial_progress"
        else:
            authoritative_process.pop("qualification", None)
            authoritative_process["qualPassed"] = False
            gate_source = "missing"
    else:
        sealed_g = authoritative_process.get("gate")
        if is_authoritative_sealed_gate(sealed_g):
            authoritative_process["gatePassed"] = bool(sealed_g.get("passed"))
            gate_source = "sealed"
        elif is_authoritative_gate_record(prog_row) and prog_row is not None:
            authoritative_process["gate"] = dict(prog_row.gate_data or {})
            authoritative_process["gatePassed"] = bool(prog_row.gate_passed)
            gate_source = "remedial_progress"
        else:
            authoritative_process.pop("gate", None)
            authoritative_process["gatePassed"] = False
            gate_source = "missing"

    if chapter_id == 4:
        sealed_reading = authoritative_process.get("readStandard")
        if has_authoritative_reading_record(sealed_reading):
            server_reading = copy.deepcopy(sealed_reading)
            authoritative_process["readStandard"] = server_reading
        else:
            server_reading = None
            authoritative_process["readStandard"] = None

    ai_audit_summary = summarize_platform_ai_audit(
        db,
        user_id=submission.user_id,
        chapter_id=chapter_id,
        until_dt=submission.submitted_at,
    )
    frozen_files = _freeze_bound_files(list(submission.files or []))
    chart_notes = build_ch5_chart_meta_notes(authoritative_process) if chapter_id == 5 else {}
    deterministic_items = compute_deterministic_items(
        chapter_id,
        authoritative_process,
        server_reading=server_reading,
        gate_source=gate_source,
    )
    schema = load_rubric_schema()
    eval_payload: Dict[str, Any] = {
        "version": rubric_version or schema["version"],
        "chapterId": chapter_id,
        "process": authoritative_process,
        "supplement": str(supplement or "")[:20000],
    }
    return {
        "chapter_id": chapter_id,
        "submission_id": submission.id,
        "submitted_at": submission.submitted_at,
        "authoritative_process": authoritative_process,
        "server_progress": _freeze_progress_snapshot(prog_row),
        "server_reading": server_reading,
        "gate_source": gate_source,
        "ai_audit_summary": ai_audit_summary,
        "frozen_files": frozen_files,
        "chart_notes": chart_notes,
        "deterministic_items": deterministic_items,
        "eval_payload": eval_payload,
        "schema": schema,
        "rubric_ver": schema["version"],
    }


def _extract_attachments_sync(
    frozen_files: List[SimpleNamespace],
    storage: Optional[StorageBackend],
    *,
    chapter_id: int,
    chart_notes: Dict[str, str],
    vision_enabled: bool,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Run bounded file text extraction and (only when vision_enabled) image preparation off the event loop."""
    if not frozen_files:
        return [], []
    attachment_summaries = extract_submission_files(
        frozen_files,
        storage,
        meta_notes_by_file_id=chart_notes,
    )
    vision_status_by_file_id: Dict[str, Dict[str, Any]] = {}
    if vision_enabled:
        vision_images = prepare_vision_images(
            frozen_files,
            storage,
            chapter_id=chapter_id,
            status_by_file_id=vision_status_by_file_id,
            vision_enabled=True,
        )
    else:
        # Skip ALL raster disk reads and Pillow decode when vision is disabled/unsupported
        vision_images = prepare_vision_images(
            frozen_files,
            storage=None,
            chapter_id=chapter_id,
            status_by_file_id=vision_status_by_file_id,
            vision_enabled=False,
        )
    apply_vision_statuses_to_summaries(
        attachment_summaries,
        vision_status_by_file_id,
        vision_enabled=vision_enabled,
    )
    return attachment_summaries, vision_images


async def _extract_attachments_async(
    frozen_files: List[SimpleNamespace],
    storage: Optional[StorageBackend],
    *,
    chapter_id: int,
    chart_notes: Dict[str, str],
    vision_enabled: bool,
    timeout: float = _EXTRACT_TIMEOUT_SECONDS,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Offload synchronous PDF/Office/image parsing to worker thread with concurrency cap & timeout guard."""
    if not frozen_files:
        return [], []
    sem = _get_extract_semaphore()
    try:
        async with sem:
            return await asyncio.wait_for(
                asyncio.to_thread(
                    _extract_attachments_sync,
                    frozen_files,
                    storage,
                    chapter_id=chapter_id,
                    chart_notes=chart_notes,
                    vision_enabled=vision_enabled,
                ),
                timeout=max(1.0, float(timeout)),
            )
    except asyncio.TimeoutError:
        logger.warning(
            "Attachment extraction timed out for chapter=%s files=%d (timeout=%.1fs)",
            chapter_id,
            len(frozen_files),
            timeout,
        )
        fallback_summaries = [
            {
                "fileId": f.id,
                "name": f.original_name,
                "kind": f.kind,
                "ext": f.original_name.rsplit(".", 1)[-1].lower() if "." in f.original_name else "",
                "sizeBytes": f.size_bytes,
                "extractStatus": "timeout_skipped",
                "statusLabel": "附件解析超时已安全跳过，仅保留元数据",
                "previewText": "",
                "truncated": True,
                **({"metaNote": chart_notes[f.id]} if f.id in chart_notes else {}),
            }
            for f in frozen_files
        ]
        return fallback_summaries, []


def _assemble_eval_context(
    db_inputs: Dict[str, Any],
    *,
    attachment_summaries: List[Dict[str, Any]],
    vision_images: List[Dict[str, Any]],
    vision_enabled: bool,
    vision_fallback: bool = False,
) -> Dict[str, Any]:
    """Build structured evidence, sanitized DB snapshot metadata, and LLM messages (pure Python, no DB I/O)."""
    effective_vision = bool(vision_enabled and not vision_fallback and vision_images)
    active_vision_images = vision_images if effective_vision else []

    structured_evidence = build_structured_evidence(
        db_inputs["chapter_id"],
        db_inputs["authoritative_process"],
        server_progress=db_inputs["server_progress"],
        server_reading=db_inputs["server_reading"],
        ai_audit_summary=db_inputs["ai_audit_summary"],
        attachment_summaries=attachment_summaries,
        submitted_at=db_inputs["submitted_at"],
    )

    messages = build_eval_messages(
        db_inputs["eval_payload"],
        server_reading=db_inputs["server_reading"],
        structured_evidence=structured_evidence,
        vision_images=active_vision_images,
        enable_vision=effective_vision,
        vision_fallback_notice=bool(vision_fallback),
    )

    sanitized_attachments = [
        {
            "fileId": a.get("fileId"),
            "name": a.get("name"),
            "kind": a.get("kind"),
            "ext": a.get("ext"),
            "sizeBytes": a.get("sizeBytes"),
            "extractStatus": a.get("extractStatus"),
            "statusLabel": a.get("statusLabel"),
            "previewText": str(a.get("previewText") or "")[:1200],
            "truncated": bool(a.get("truncated")),
            **({"visionStatus": a.get("visionStatus")} if a.get("visionStatus") else {}),
            **({"visionLabel": a.get("visionLabel")} if a.get("visionLabel") else {}),
        }
        for a in attachment_summaries
    ]
    vision_meta = [
        {
            "fileId": img.get("fileId"),
            "index": img.get("index"),
            "label": img.get("label"),
            "mimeType": img.get("mimeType"),
            "sizeBytes": img.get("sizeBytes"),
            "visionStatus": img.get("visionStatus"),
        }
        for img in active_vision_images
    ]
    evidence_snapshot_record = {
        "evidenceBuilderVersion": "v3-multimodal-aligned",
        "gateSource": db_inputs["gate_source"],
        "visionFallback": bool(vision_fallback),
        "visionIncludedCount": len(active_vision_images),
        "platformAiAudit": db_inputs["ai_audit_summary"],
        "attachmentSummaries": sanitized_attachments,
        "visionImages": vision_meta,
        "structuredEvidence": structured_evidence,
    }
    return {
        "structured_evidence": structured_evidence,
        "vision_images": active_vision_images,
        "messages": messages,
        "evidence_snapshot_record": evidence_snapshot_record,
        "vision_fallback": bool(vision_fallback),
    }


def _downgrade_attachment_summaries_for_text_fallback(
    attachment_summaries: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Mark previously included multimodal images as omitted so rebuilt plain-text evidence stays truthful."""
    cloned = copy.deepcopy(attachment_summaries)
    fallback_statuses: Dict[str, Dict[str, Any]] = {}
    for item in cloned:
        if item.get("visionStatus") == "included":
            fid = str(item.get("fileId") or "")
            if fid:
                fallback_statuses[fid] = {"visionStatus": "vision_fallback_omitted"}
    if fallback_statuses:
        apply_vision_statuses_to_summaries(cloned, fallback_statuses, vision_enabled=False)
    return cloned


async def _call_eval_with_single_vision_fallback(
    db_inputs: Dict[str, Any],
    *,
    attachment_summaries: List[Dict[str, Any]],
    vision_images: List[Dict[str, Any]],
    vision_enabled: bool,
    api_key: str,
    base_url: str,
    eval_model: str,
    settings: Settings,
) -> Tuple[str, str, Optional[Dict[str, Any]], Dict[str, Any]]:
    """Single-layer multimodal call with precise HTTP 400 vision/response_format fallback & full plain-text rebuild."""
    ctx = _assemble_eval_context(
        db_inputs,
        attachment_summaries=attachment_summaries,
        vision_images=vision_images,
        vision_enabled=vision_enabled,
        vision_fallback=False,
    )
    has_images = messages_have_image_parts(ctx["messages"])
    total_timeout = 85.0 if has_images else 70.0
    deadline = time.monotonic() + total_timeout

    async def _invoke_with_json_mode(msgs: List[Dict[str, Any]]) -> Tuple[str, str, Optional[Dict[str, Any]]]:
        rem = max(0.5, deadline - time.monotonic())
        try:
            return await call_deepseek_chat_async(
                api_key,
                msgs,
                base_url=base_url,
                model=eval_model,
                temperature=0.2,
                max_tokens=AI_EVAL_MAX_TOKENS,
                timeout=rem,
                response_format={"type": "json_object"},
                allowed_hosts=settings.ai_allowed_hosts,
                allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                trust_env=settings.httpx_trust_env,
            )
        except UpstreamHttpError as rf_exc:
            rem_after = deadline - time.monotonic()
            if not (is_response_format_unsupported_http400(rf_exc.code, rf_exc.response_body) and rem_after > 0.5):
                raise
            logger.info(
                "Upstream rejected response_format=json_object (HTTP 400) for submission=%s model=%s; retrying without response_format",
                db_inputs["submission_id"],
                eval_model,
            )
            return await call_deepseek_chat_async(
                api_key,
                msgs,
                base_url=base_url,
                model=eval_model,
                temperature=0.2,
                max_tokens=AI_EVAL_MAX_TOKENS,
                timeout=max(0.5, rem_after),
                response_format=None,
                allowed_hosts=settings.ai_allowed_hosts,
                allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                trust_env=settings.httpx_trust_env,
            )

    try:
        reply, model_used, usage = await _invoke_with_json_mode(ctx["messages"])
        return reply, model_used, usage, ctx
    except UpstreamHttpError as exc:
        remaining = deadline - time.monotonic()
        if not (has_images and is_vision_unsupported_http400(exc.code, exc.response_body) and remaining > 0.5):
            raise
        logger.info(
            "Upstream rejected multimodal image_url (HTTP 400) for submission=%s model=%s; rebuilding plain-text prompt (remaining=%.1fs)",
            db_inputs["submission_id"],
            eval_model,
            remaining,
        )
        fallback_summaries = _downgrade_attachment_summaries_for_text_fallback(attachment_summaries)
        fallback_ctx = _assemble_eval_context(
            db_inputs,
            attachment_summaries=fallback_summaries,
            vision_images=[],
            vision_enabled=False,
            vision_fallback=True,
        )
        reply, model_used, usage = await _invoke_with_json_mode(fallback_ctx["messages"])
        return reply, model_used, usage, fallback_ctx


async def _call_and_validate_eval(
    db_inputs: Dict[str, Any],
    *,
    attachment_summaries: List[Dict[str, Any]],
    vision_images: List[Dict[str, Any]],
    vision_enabled: bool,
    api_key: str,
    base_url: str,
    eval_model: str,
    settings: Settings,
) -> Tuple[Dict[str, Dict[str, Any]], str, Optional[Dict[str, Any]], Dict[str, Any]]:
    """Invoke upstream AI eval and validate output; performs 1 bounded JSON format-repair retry on format errors."""
    t_start = time.monotonic()
    reply, model_used, usage, final_ctx = await _call_eval_with_single_vision_fallback(
        db_inputs,
        attachment_summaries=attachment_summaries,
        vision_images=vision_images,
        vision_enabled=vision_enabled,
        api_key=api_key,
        base_url=base_url,
        eval_model=eval_model,
        settings=settings,
    )
    try:
        items = validate_ai_eval_reply(
            reply,
            db_inputs["eval_payload"],
            server_reading=db_inputs["server_reading"],
            gate_source=db_inputs["gate_source"],
        )
        return items, model_used, usage, final_ctx
    except (ValueError, TypeError, KeyError) as first_err:
        elapsed = time.monotonic() - t_start
        remaining = max(0.0, 80.0 - elapsed)
        if remaining < 6.0:
            raise
        sub_specs = subjective_process_items_for(db_inputs["chapter_id"])
        spec_desc = "、".join(f"{it['id']}（满分 {it['max']}）" for it in sub_specs)
        logger.info(
            "AI eval reply failed validation submission=%s err=%s (%s); performing 1 bounded format-repair retry (remaining=%.1fs)",
            db_inputs["submission_id"],
            type(first_err).__name__,
            str(first_err)[:120],
            remaining,
        )
        repair_msgs = list(final_ctx["messages"]) + [
            {
                "role": "user",
                "content": (
                    f"上一次回复未通过格式校验（原因：{str(first_err)[:100]}）。"
                    f"请严格只输出一个合法 JSON 对象，格式为 {{\"items\":{{\"指标id\":{{\"score\":数字或null,\"evidence\":\"简明中文评语\"}}}}}}，"
                    f"必须完整包含全部待评指标：{spec_desc}，每项 score 在 0 至对应满分之间（最多1位小数，数字类型）且 evidence 非空，不得输出 JSON 之外的任何说明文字。"
                ),
            }
        ]
        try:
            retry_reply, retry_model, retry_usage = await call_deepseek_chat_async(
                api_key,
                repair_msgs,
                base_url=base_url,
                model=eval_model,
                temperature=0.1,
                max_tokens=AI_EVAL_MAX_TOKENS,
                timeout=min(45.0, remaining),
                response_format={"type": "json_object"},
                allowed_hosts=settings.ai_allowed_hosts,
                allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                trust_env=settings.httpx_trust_env,
            )
        except UpstreamHttpError as rf_exc:
            if not is_response_format_unsupported_http400(rf_exc.code, rf_exc.response_body):
                raise first_err
            retry_reply, retry_model, retry_usage = await call_deepseek_chat_async(
                api_key,
                repair_msgs,
                base_url=base_url,
                model=eval_model,
                temperature=0.1,
                max_tokens=AI_EVAL_MAX_TOKENS,
                timeout=min(45.0, max(5.0, 80.0 - (time.monotonic() - t_start))),
                response_format=None,
                allowed_hosts=settings.ai_allowed_hosts,
                allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                trust_env=settings.httpx_trust_env,
            )
        items = validate_ai_eval_reply(
            retry_reply,
            db_inputs["eval_payload"],
            server_reading=db_inputs["server_reading"],
            gate_source=db_inputs["gate_source"],
        )
        return items, retry_model, retry_usage, final_ctx


def _claim_ai_eval_run(
    db: Session,
    submission_id: str,
    *,
    allow_rerun_completed: bool,
    status_message: str,
    user_id: Optional[int] = None,
    recovery_only: bool = False,
    expected_status: Optional[str] = None,
    expected_prior_run_id: Optional[str] = None,
    orphan_queued_seconds: int = AI_EVAL_ORPHAN_QUEUED_SECONDS,
    stale_running_seconds: int = AI_EVAL_STALE_SECONDS,
) -> Tuple[str, Optional[str]]:
    """Atomically lock the student's User row (consistent lock order: users -> submissions)
    and claim an exclusive AI evaluation execution lease.

    When recovery_only=True, the SQL predicate strictly re-verifies that the row is STILL an orphaned
    'queued' row or a stale-lease 'running' row matching the candidate generation — NEVER re-claiming
    a row that another worker already finished or marked 'failed'!
    """
    uid = int(user_id) if user_id is not None else db.scalar(
        select(Submission.user_id).where(Submission.id == submission_id)
    )
    if uid is None:
        return "not_found", None

    # Serialize lease acquisition with student deletion AND in-flight AI writebacks on the same student
    locked_uid = db.scalar(select(User.id).where(User.id == int(uid)).with_for_update())
    if locked_uid is None:
        db.rollback()
        return "not_found", None

    exists_sub_id = db.scalar(
        select(Submission.id)
        .where(Submission.id == submission_id)
        .execution_options(populate_existing=True)
    )
    if exists_sub_id is None:
        db.rollback()
        return "not_found", None

    run_id = uuid.uuid4().hex
    now = utcnow()
    stale_cutoff = now - timedelta(seconds=max(1, int(stale_running_seconds)))

    if recovery_only:
        queued_cutoff = now - timedelta(seconds=max(0, int(orphan_queued_seconds)))
        if expected_status == "queued":
            conditions = [
                Submission.id == submission_id,
                Submission.ai_eval_status == "queued",
                Submission.submitted_at <= queued_cutoff,
            ]
            if expected_prior_run_id is None:
                conditions.append(Submission.ai_eval_run_id.is_(None))
            else:
                conditions.append(Submission.ai_eval_run_id == expected_prior_run_id)
        elif expected_status == "running":
            conditions = [
                Submission.id == submission_id,
                Submission.ai_eval_status == "running",
                or_(
                    Submission.ai_eval_started_at.is_(None),
                    Submission.ai_eval_started_at < stale_cutoff,
                ),
            ]
            if expected_prior_run_id is None:
                conditions.append(Submission.ai_eval_run_id.is_(None))
            else:
                conditions.append(Submission.ai_eval_run_id == expected_prior_run_id)
        else:
            db.rollback()
            return "busy", None
    else:
        conditions = [
            Submission.id == submission_id,
            or_(
                Submission.ai_eval_status.is_(None),
                Submission.ai_eval_status != "running",
                Submission.ai_eval_started_at.is_(None),
                Submission.ai_eval_started_at < stale_cutoff,
            ),
        ]
        if not allow_rerun_completed:
            conditions.append(
                or_(
                    Submission.ai_eval_status.is_(None),
                    Submission.ai_eval_status != "completed",
                )
            )

    res = db.execute(
        update(Submission)
        .where(*conditions)
        .values(
            ai_eval_status="running",
            ai_eval_message=status_message,
            ai_eval_run_id=run_id,
            ai_eval_started_at=now,
        )
        .execution_options(synchronize_session=False)
    )
    db.commit()
    if res.rowcount != 1:
        return "busy", None
    return "claimed", run_id


def _renew_ai_eval_lease(session_factory, submission_id: str, run_id: str) -> bool:
    """Refresh lease timestamp right after slow attachment extraction so active LLM calls are never deemed stale."""
    with session_factory() as db:
        res = db.execute(
            update(Submission)
            .where(
                Submission.id == submission_id,
                Submission.ai_eval_run_id == run_id,
                Submission.ai_eval_status == "running",
            )
            .values(ai_eval_started_at=utcnow())
            .execution_options(synchronize_session=False)
        )
        db.commit()
        return res.rowcount == 1


def _build_deterministic_only_items(
    chapter_id: int,
    deterministic_items: Dict[str, Dict[str, Any]],
) -> Dict[str, Dict[str, Any]]:
    """Build full AI seat item map preserving server-computed deterministic scores when LLM fails."""
    return build_deterministic_ai_seat_items(
        chapter_id,
        deterministic_items,
        pending_evidence="AI 模型本次暂未返回有效评阅，本项暂待重评（服务端核验项已独立保留）。",
    )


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
    ai_eval_status: str = "completed",
    ai_eval_message: Optional[str] = None,
    expected_run_id: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    # Lock student's User row FIRST (consistent lock order: users -> child tables) to serialize with student delete
    locked_uid = db.scalar(select(User.id).where(User.id == submission.user_id).with_for_update())
    if locked_uid is None:
        db.rollback()
        return None
    fresh_sub = db.scalar(
        select(Submission)
        .options(joinedload(Submission.user))
        .where(Submission.id == submission.id)
        .execution_options(populate_existing=True)
    )
    if fresh_sub is None or (
        expected_run_id is not None
        and (fresh_sub.ai_eval_run_id != expected_run_id or fresh_sub.ai_eval_status != "running")
    ):
        db.rollback()
        return None
    submission = fresh_sub
    now = utcnow()
    existing = db.scalar(
        select(Assessment)
        .where(
            Assessment.user_id == submission.user_id,
            Assessment.chapter_id == submission.chapter_id,
            Assessment.submission_id == submission.id,
            Assessment.rubric_version == rubric_ver,
            Assessment.seat == "ai",
        )
        .execution_options(populate_existing=True)
    )
    if existing:
        # Upgrading the initial deterministic seed row to the first real LLM evaluation does not pollute history
        should_archive = not (
            existing.ai_model == "server-deterministic" and model_used != "server-deterministic"
        )
        if should_archive:
            hist = list(existing.history or [])
            hist.append(_seat_to_review_dict(existing))
            existing.history = hist
        existing.status = "submitted"
        existing.items = items
        existing.evaluator_user_id = evaluator_user_id
        existing.evaluator_account = "server" if model_used == "server-deterministic" else "deepseek"
        existing.evaluator_name = "服务端核验" if model_used == "server-deterministic" else "DeepSeek"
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
                evaluator_account="server" if model_used == "server-deterministic" else "deepseek",
                evaluator_name="服务端核验" if model_used == "server-deterministic" else "DeepSeek",
                ai_model=model_used,
                evidence_snapshot=authoritative_process,
                supplement_text=supplement,
                history=[],
                submitted_at=now,
            )
        )
    submission.ai_eval_status = ai_eval_status
    submission.ai_eval_message = ai_eval_message
    submission.ai_eval_started_at = None
    db.commit()
    all_seats = db.scalars(
        select(Assessment).where(
            Assessment.submission_id == submission.id,
            Assessment.rubric_version == rubric_ver,
        )
    ).all()
    return build_submission_assessment_record(submission, all_seats, rubric_ver)


def _persist_deterministic_fallback_if_needed(
    db: Session,
    *,
    submission: Submission,
    rubric_ver: str,
    deterministic_items: Dict[str, Dict[str, Any]],
    evidence_snapshot: Dict[str, Any],
    supplement: str,
    evaluator_user_id: Optional[int],
    status_message: str,
    expected_run_id: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Save deterministic gate/reading scores when LLM fails so stable scores are never lost."""
    locked_uid = db.scalar(select(User.id).where(User.id == submission.user_id).with_for_update())
    if locked_uid is None:
        db.rollback()
        return None
    fresh_sub = db.scalar(
        select(Submission)
        .options(joinedload(Submission.user))
        .where(Submission.id == submission.id)
        .execution_options(populate_existing=True)
    )
    if fresh_sub is None or (
        expected_run_id is not None
        and (fresh_sub.ai_eval_run_id != expected_run_id or fresh_sub.ai_eval_status != "running")
    ):
        db.rollback()
        return None
    submission = fresh_sub
    has_scored_det = any(v.get("score") is not None for v in deterministic_items.values())
    existing = db.scalar(
        select(Assessment)
        .where(
            Assessment.user_id == submission.user_id,
            Assessment.chapter_id == submission.chapter_id,
            Assessment.submission_id == submission.id,
            Assessment.rubric_version == rubric_ver,
            Assessment.seat == "ai",
        )
        .execution_options(populate_existing=True)
    )
    if existing is not None:
        existing_scored = sum(
            1 for v in (existing.items or {}).values() if isinstance(v, dict) and v.get("score") is not None
        )
        det_scored = sum(1 for v in deterministic_items.values() if v.get("score") is not None)
        if existing_scored >= det_scored:
            # Never overwrite an existing richer AI seat; update stale "正在排队等待" wording on deterministic seeds cleanly
            total_items = len(items_for(int(submission.chapter_id), "ai"))
            if existing.ai_model != "server-deterministic" and existing_scored >= total_items:
                submission.ai_eval_status = "completed"
                submission.ai_eval_message = None
            else:
                submission.ai_eval_status = "failed"
                submission.ai_eval_message = status_message
                if existing.ai_model == "server-deterministic" and isinstance(existing.items, dict):
                    updated_items = {}
                    changed_ev = False
                    for k, v in existing.items.items():
                        if isinstance(v, dict) and v.get("score") is None:
                            updated_items[k] = {**v, "evidence": status_message}
                            changed_ev = True
                        else:
                            updated_items[k] = v
                    if changed_ev:
                        existing.items = updated_items
                        existing.updated_at = utcnow()
            submission.ai_eval_started_at = None
            db.commit()
            all_seats = db.scalars(
                select(Assessment).where(
                    Assessment.submission_id == submission.id,
                    Assessment.rubric_version == rubric_ver,
                )
            ).all()
            return build_submission_assessment_record(submission, all_seats, rubric_ver)

    if not has_scored_det:
        submission.ai_eval_status = "failed"
        submission.ai_eval_message = status_message
        submission.ai_eval_started_at = None
        db.commit()
        return None

    fallback_items = _build_deterministic_only_items(int(submission.chapter_id), deterministic_items)
    return _upsert_ai_assessment(
        db,
        submission=submission,
        rubric_ver=rubric_ver,
        items=fallback_items,
        model_used="server-deterministic",
        authoritative_process=evidence_snapshot,
        supplement=supplement,
        evaluator_user_id=evaluator_user_id,
        ai_eval_status="failed",
        ai_eval_message=status_message,
        expected_run_id=expected_run_id,
    )


async def run_auto_ai_evaluation(
    submission_id: str,
    *,
    session_factory,
    settings: Settings,
    ai_cache: AiConfigCache,
    storage: Optional[StorageBackend] = None,
    recovery_only: bool = False,
    expected_status: Optional[str] = None,
    expected_prior_run_id: Optional[str] = None,
    orphan_queued_seconds: int = AI_EVAL_ORPHAN_QUEUED_SECONDS,
    stale_running_seconds: int = AI_EVAL_STALE_SECONDS,
) -> bool:
    """Background task triggered after student submission commits or recovery sweeps.

    - Uses atomic SQL conditional claim so concurrent triggers NEVER double-call DeepSeek or overwrite history.
    - Binds claimed run_id immediately upon claim commit so Phase-1 exceptions NEVER skip generation fencing.
    - Releases DB session BEFORE off-loop attachment extraction and outbound HTTP, renewing lease before LLM calls.
    Returns True when this invocation actually claimed and processed the run, False if skipped/busy.
    """
    t0 = time.monotonic()
    ch_id: Optional[int] = None
    rubric_ver = load_rubric_schema()["version"]
    deterministic_items: Dict[str, Dict[str, Any]] = {}
    evidence_snapshot_record: Dict[str, Any] = {}
    run_id: Optional[str] = None
    claimed_holder: Dict[str, Any] = {"run_id": None, "ch_id": None, "rubric_ver": rubric_ver}
    try:
        # Phase 1: short-lived DB transaction off the ASGI event loop — check config, claim lease, freeze DB inputs
        def _phase1_auto():
            with session_factory() as db:
                sub_row = db.scalar(
                    select(Submission)
                    .options(joinedload(Submission.user), joinedload(Submission.files))
                    .where(Submission.id == submission_id)
                )
                if sub_row is None:
                    return None
                local_ch_id = int(sub_row.chapter_id)
                local_uid = int(sub_row.user_id)
                cur_run_id = sub_row.ai_eval_run_id
                schema = load_rubric_schema()
                local_rubric_ver = schema["version"]
                claimed_holder["ch_id"] = local_ch_id
                claimed_holder["rubric_ver"] = local_rubric_ver

                cfg = resolve_ai_config(db, settings)
                if not cfg.enabled or not cfg.api_key:
                    if recovery_only:
                        return None
                    # Acquire user row lock + populate_existing and verify no newer lease took over
                    locked_uid = db.scalar(select(User.id).where(User.id == local_uid).with_for_update())
                    if locked_uid is None:
                        db.rollback()
                        return None
                    fresh_sub = db.scalar(
                        select(Submission)
                        .where(Submission.id == submission_id)
                        .execution_options(populate_existing=True)
                    )
                    if (
                        fresh_sub is None
                        or fresh_sub.ai_eval_run_id != cur_run_id
                        or fresh_sub.ai_eval_status in ("running", "completed")
                    ):
                        db.rollback()
                        return None
                    if not cfg.enabled:
                        fresh_sub.ai_eval_status = "disabled"
                        fresh_sub.ai_eval_message = "教师已暂停平台 DeepSeek 服务；服务端核验分已保留，其余主观项暂为待补。"
                    else:
                        fresh_sub.ai_eval_status = "unconfigured"
                        fresh_sub.ai_eval_message = "尚未配置 DeepSeek API Key；服务端核验分已保留，其余主观项暂为待补。"
                    fresh_sub.ai_eval_started_at = None
                    db.commit()
                    return None

                claim_status, claimed_run_id = _claim_ai_eval_run(
                    db,
                    submission_id,
                    allow_rerun_completed=False,
                    status_message="正在执行 DeepSeek 自动循证评价…",
                    user_id=local_uid,
                    recovery_only=recovery_only,
                    expected_status=expected_status,
                    expected_prior_run_id=expected_prior_run_id,
                    orphan_queued_seconds=orphan_queued_seconds,
                    stale_running_seconds=stale_running_seconds,
                )
                if claim_status != "claimed" or claimed_run_id is None:
                    return None
                # Fence immediately in outer holder right after claim commit so Phase-1 errors never bypass run_id check!
                claimed_holder["run_id"] = claimed_run_id

                inputs = _load_db_eval_inputs(
                    db,
                    sub_row,
                    supplement="",
                    rubric_version=local_rubric_ver,
                )
                return {
                    "ch_id": local_ch_id,
                    "rubric_ver": local_rubric_ver,
                    "run_id": claimed_run_id,
                    "db_inputs": inputs,
                    "api_key": cfg.api_key,
                    "base_url": cfg.base_url,
                    "eval_model": cfg.eval_model,
                    "use_vision": model_supports_vision(cfg.eval_model, cfg.base_url),
                }

        p1 = await run_in_threadpool(_phase1_auto)
        if p1 is None:
            return False
        ch_id = p1["ch_id"]
        rubric_ver = p1["rubric_ver"]
        run_id = p1["run_id"]
        db_inputs = p1["db_inputs"]
        deterministic_items = db_inputs["deterministic_items"]
        api_key = p1["api_key"]
        base_url = p1["base_url"]
        eval_model = p1["eval_model"]
        use_vision = p1["use_vision"]

        # Phase 2: DB session is CLOSED — offload file/image extraction, renew lease, then perform outbound HTTP
        attachment_summaries, vision_images = await _extract_attachments_async(
            db_inputs["frozen_files"],
            storage,
            chapter_id=db_inputs["chapter_id"],
            chart_notes=db_inputs["chart_notes"],
            vision_enabled=use_vision,
        )
        still_owned = await run_in_threadpool(_renew_ai_eval_lease, session_factory, submission_id, run_id)
        if not still_owned:
            return True
        items, model_used, _usage, final_ctx = await _call_and_validate_eval(
            db_inputs,
            attachment_summaries=attachment_summaries,
            vision_images=vision_images,
            vision_enabled=use_vision,
            api_key=api_key,
            base_url=base_url,
            eval_model=eval_model,
            settings=settings,
        )
        evidence_snapshot_record = final_ctx["evidence_snapshot_record"]

        # Phase 3: fresh DB session off event loop — lock user, populate_existing, verify run generation & persist
        def _phase3_auto():
            with session_factory() as db:
                sub_row = db.scalar(
                    select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
                )
                if sub_row is None or sub_row.ai_eval_run_id != run_id or sub_row.ai_eval_status != "running":
                    return
                sub_uid = int(sub_row.user_id)
                sub_acc = str(sub_row.user.account) if sub_row.user else ""
                sub_role = str(sub_row.user.role) if sub_row.user else "student"
                saved = _upsert_ai_assessment(
                    db,
                    submission=sub_row,
                    rubric_ver=rubric_ver,
                    items=items,
                    model_used=model_used,
                    authoritative_process=evidence_snapshot_record,
                    supplement="",
                    evaluator_user_id=None,
                    ai_eval_status="completed",
                    ai_eval_message=(
                        "上游模型暂不支持图片直读，已自动降级为纯文本循证评价。"
                        if final_ctx.get("vision_fallback")
                        else None
                    ),
                    expected_run_id=run_id,
                )
                if saved is not None:
                    _record_audit(
                        db,
                        user_id=sub_uid,
                        user_account=sub_acc,
                        user_role=sub_role,
                        action="auto_evaluate",
                        chapter_id=ch_id,
                        status_code=200,
                        provider="deepseek",
                        model=model_used,
                        latency_ms=int((time.monotonic() - t0) * 1000),
                    )

        await run_in_threadpool(_phase3_auto)
        return True
    except Exception as exc:
        run_id = run_id or claimed_holder.get("run_id")
        ch_id = ch_id if ch_id is not None else claimed_holder.get("ch_id")
        rubric_ver = claimed_holder.get("rubric_ver") or rubric_ver
        logger.warning(
            "Auto AI eval failed submission=%s chapter=%s run=%s err=%s detail=%s",
            submission_id,
            ch_id,
            (run_id or "")[:8],
            type(exc).__name__,
            str(exc)[:160],
        )
        # Strict generation fence: if failure happened BEFORE we ever owned a committed run_id lease,
        # NEVER mutate Submission status (another worker may own it!).
        if not run_id:
            return False
        try:
            def _phase3_auto_fail():
                with session_factory() as db:
                    sub_row = db.scalar(
                        select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
                    )
                    if sub_row is None or sub_row.ai_eval_run_id != run_id or sub_row.ai_eval_status != "running":
                        return
                    sub_uid = int(sub_row.user_id)
                    sub_acc = str(sub_row.user.account) if sub_row.user else ""
                    sub_role = str(sub_row.user.role) if sub_row.user else "student"
                    if isinstance(exc, UpstreamQueueFullError):
                        fail_msg = "AI 评价并发繁忙，已保留服务端核验分，可稍后一键重试补全其余项。"
                    elif isinstance(exc, UpstreamHttpError):
                        fail_msg = f"DeepSeek 上游暂不可用（HTTP {exc.code}），已保留服务端核验分，可由教师手动触发重试。"
                    else:
                        fail_msg = "自动 AI 评价暂未完成，已保留服务端核验分（若有），可由教师一键触发重试。"

                    saved_fb = _persist_deterministic_fallback_if_needed(
                        db,
                        submission=sub_row,
                        rubric_ver=rubric_ver,
                        deterministic_items=deterministic_items,
                        evidence_snapshot=evidence_snapshot_record or {
                            "evidenceBuilderVersion": "v3-deterministic-fallback",
                        },
                        supplement="",
                        evaluator_user_id=None,
                        status_message=fail_msg,
                        expected_run_id=run_id,
                    )
                    if saved_fb is not None or db.scalar(select(User.id).where(User.id == sub_uid)) is not None:
                        _record_audit(
                            db,
                            user_id=sub_uid,
                            user_account=sub_acc,
                            user_role=sub_role,
                            action="auto_evaluate",
                            chapter_id=ch_id,
                            status_code=502,
                            blocked_reason=type(exc).__name__[:64],
                            provider="deepseek",
                            latency_ms=int((time.monotonic() - t0) * 1000),
                        )

            await run_in_threadpool(_phase3_auto_fail)
        except Exception as persist_exc:
            logger.warning(
                "Auto AI eval failure-state write failed submission=%s err=%s",
                submission_id,
                type(persist_exc).__name__,
            )
        return True


async def recover_stale_ai_evaluations(
    *,
    session_factory,
    settings: Settings,
    ai_cache: AiConfigCache,
    storage: Optional[StorageBackend] = None,
    max_batch: int = 10,
    orphan_queued_seconds: int = AI_EVAL_ORPHAN_QUEUED_SECONDS,
    stale_running_seconds: int = AI_EVAL_STALE_SECONDS,
) -> int:
    """Safely reclaim orphaned 'queued' or stale-lease 'running' submissions across multi-worker restarts.

    - Strictly skips when AI is disabled or unconfigured (never wastes calls or loops).
    - Snapshots each candidate's (id, status, run_id) and enforces atomic recovery-only SQL claim so two
      workers NEVER double-invoke DeepSeek even if worker A finishes or marks a candidate 'failed' first.
    """
    def _find_candidates() -> List[Tuple[str, str, Optional[str]]]:
        with session_factory() as db:
            cfg = resolve_ai_config(db, settings)
            if not cfg.enabled or not cfg.api_key:
                return []
            now = utcnow()
            queued_cutoff = now - timedelta(seconds=max(0, int(orphan_queued_seconds)))
            running_cutoff = now - timedelta(seconds=max(1, int(stale_running_seconds)))
            rows = db.execute(
                select(Submission.id, Submission.ai_eval_status, Submission.ai_eval_run_id)
                .where(
                    or_(
                        (Submission.ai_eval_status == "queued") & (Submission.submitted_at <= queued_cutoff),
                        (Submission.ai_eval_status == "running")
                        & or_(
                            Submission.ai_eval_started_at.is_(None),
                            Submission.ai_eval_started_at < running_cutoff,
                        ),
                    )
                )
                .order_by(Submission.submitted_at.asc())
                .limit(max(1, int(max_batch)))
            ).all()
            return [(str(r[0]), str(r[1]), (str(r[2]) if r[2] is not None else None)) for r in rows]

    candidates = await run_in_threadpool(_find_candidates)
    if not candidates:
        return 0
    logger.info("AI eval recovery sweep found %d stale/orphaned submission(s)", len(candidates))
    claimed_count = 0
    for sid, cand_status, cand_run_id in candidates:
        did_claim = await run_auto_ai_evaluation(
            sid,
            session_factory=session_factory,
            settings=settings,
            ai_cache=ai_cache,
            storage=storage,
            recovery_only=True,
            expected_status=cand_status,
            expected_prior_run_id=cand_run_id,
            orphan_queued_seconds=orphan_queued_seconds,
            stale_running_seconds=stale_running_seconds,
        )
        if did_claim:
            claimed_count += 1
    return claimed_count


async def ai_eval_recovery_loop(
    *,
    session_factory,
    settings: Settings,
    ai_cache: AiConfigCache,
    storage: Optional[StorageBackend] = None,
    initial_delay_seconds: float = 5.0,
    interval_seconds: float = AI_EVAL_RECOVERY_INTERVAL_SECONDS,
) -> None:
    """Non-blocking background sweeper started in app lifespan; cleanly cancelled on shutdown."""
    try:
        await asyncio.sleep(max(0.1, float(initial_delay_seconds)))
        while True:
            try:
                await recover_stale_ai_evaluations(
                    session_factory=session_factory,
                    settings=settings,
                    ai_cache=ai_cache,
                    storage=storage,
                )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("AI eval recovery sweep error: %s", type(exc).__name__)
            await asyncio.sleep(max(10.0, float(interval_seconds)))
    except asyncio.CancelledError:
        return


@router.post("/evaluate")
async def ai_evaluate(
    request: Request,
    user: User = Depends(require_roles_no_session("teacher", "industry")),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
    storage: StorageBackend = Depends(get_storage),
):
    t0 = time.monotonic()
    session_factory = request.app.state.session_factory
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

    # Phase 1: short-lived DB session off the ASGI event loop — validate, lock user & claim lease, freeze inputs
    def _phase1_manual():
        with session_factory() as db:
            sub_row = db.scalar(
                select(Submission)
                .options(joinedload(Submission.user), joinedload(Submission.files))
                .where(Submission.id == submission_id)
            )
            if not sub_row:
                return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"}), None

            if payload.get("chapterId") is not None:
                try:
                    if int(payload.get("chapterId")) != int(sub_row.chapter_id):
                        return (
                            JSONResponse(
                                status_code=400,
                                content={"ok": False, "error": "CHAPTER_MISMATCH", "message": "请求卷次与数据库呈卷记录不一致。"},
                            ),
                            None,
                        )
                except (TypeError, ValueError):
                    return JSONResponse(status_code=400, content={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"}), None

            blocked = _enforce_ai_boundaries(
                db,
                user=user,
                chapter_id=sub_row.chapter_id,
                payload=payload,
                action="evaluate",
            )
            if blocked is not None:
                return blocked, None

            cfg = ai_cache.get(db, settings)
            inputs = _load_db_eval_inputs(
                db,
                sub_row,
                supplement=str(payload.get("supplement") or ""),
                rubric_version=payload.get("version") or None,
            )
            # Validate rubric version / process structure before checking upstream or claiming run
            try:
                schema = inputs["schema"]
                if inputs["eval_payload"].get("version") != schema["version"]:
                    raise ValueError("评分量表版本不一致，请刷新页面。")
                if not isinstance(inputs["eval_payload"].get("process"), dict) or not inputs["eval_payload"]["process"]:
                    raise ValueError("尚无可读的过程证据，请补齐后评价。")
            except (ValueError, TypeError, KeyError) as exc:
                return (
                    JSONResponse(
                        status_code=400,
                        content={"ok": False, "error": "INVALID_EVALUATION", "message": str(exc) or "量表版本、卷次或过程证据无效，请刷新并核对。"},
                    ),
                    None,
                )

            if not cfg.enabled:
                return (
                    JSONResponse(status_code=503, content={"ok": False, "error": "AI_DISABLED", "message": "教师已暂停平台 DeepSeek 服务，AI 评价保持待评。"}),
                    None,
                )
            if not cfg.api_key:
                if cfg.key_status == "decrypt_failed_reenter_required":
                    msg_local = "数据库 AI 密钥解密失败，需教师重新录入 API Key，AI 评价保持待评。"
                elif cfg.key_status == "env_key_url_mismatch":
                    msg_local = "切换新 AI 地址后尚未配置对应的 API Key，已拒绝使用环境兜底密钥，AI 评价保持待评。"
                else:
                    msg_local = "服务端 DeepSeek 未配置，AI 评价保持待评。"
                return (
                    JSONResponse(status_code=503, content={"ok": False, "error": "NOT_CONFIGURED", "keyStatus": cfg.key_status, "message": msg_local}),
                    None,
                )

            claim_status, claimed_run_id = _claim_ai_eval_run(
                db,
                submission_id,
                allow_rerun_completed=True,
                status_message="教师已触发 DeepSeek 循证评价，正在执行…",
                user_id=int(sub_row.user_id),
            )
            if claim_status == "not_found":
                return (
                    JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND", "message": "呈卷或学生账号已不存在。"}),
                    None,
                )
            if claim_status != "claimed" or claimed_run_id is None:
                return (
                    JSONResponse(
                        status_code=409,
                        content={
                            "ok": False,
                            "error": "EVAL_ALREADY_RUNNING",
                            "message": "该份呈卷已有 AI 评价任务正在运行中，请稍候片刻刷新查看结果，避免重复调用。",
                        },
                    ),
                    None,
                )

            return None, {
                "run_id": claimed_run_id,
                "db_inputs": inputs,
                "api_key": cfg.api_key,
                "base_url": cfg.base_url,
                "eval_model": cfg.eval_model,
                "use_vision": model_supports_vision(cfg.eval_model, cfg.base_url),
                "ch_id": inputs["chapter_id"],
                "rubric_ver": inputs["rubric_ver"],
                "deterministic_items": inputs["deterministic_items"],
                "eval_payload": inputs["eval_payload"],
            }

    p1_err, p1_data = await run_in_threadpool(_phase1_manual)
    if p1_err is not None:
        return p1_err

    run_id = p1_data["run_id"]
    db_inputs = p1_data["db_inputs"]
    api_key = p1_data["api_key"]
    base_url = p1_data["base_url"]
    eval_model = p1_data["eval_model"]
    use_vision = p1_data["use_vision"]
    ch_id = p1_data["ch_id"]
    rubric_ver = p1_data["rubric_ver"]
    deterministic_items = p1_data["deterministic_items"]
    eval_payload = p1_data["eval_payload"]

    # Phase 2: DB session is CLOSED — offload file extraction & perform outbound HTTP
    evidence_snapshot_record: Dict[str, Any] = {}
    def _manual_eval_fail_persist(status_message: str, status_code: int, blocked_reason: Optional[str] = None):
        with session_factory() as db:
            sub_row = db.scalar(select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id))
            fallback_rec = None
            if sub_row is not None and sub_row.ai_eval_run_id == run_id:
                fallback_rec = _persist_deterministic_fallback_if_needed(
                    db,
                    submission=sub_row,
                    rubric_ver=rubric_ver,
                    deterministic_items=deterministic_items,
                    evidence_snapshot=evidence_snapshot_record or {"evidenceBuilderVersion": "v3-deterministic-fallback"},
                    supplement=eval_payload["supplement"],
                    evaluator_user_id=user.id,
                    status_message=status_message,
                    expected_run_id=run_id,
                )
            _record_audit(
                db,
                user=user,
                action="evaluate",
                chapter_id=ch_id,
                status_code=status_code,
                blocked_reason=blocked_reason,
                provider="deepseek",
                model=eval_model,
                latency_ms=int((time.monotonic() - t0) * 1000),
            )
            return fallback_rec

    try:
        attachment_summaries, vision_images = await _extract_attachments_async(
            db_inputs["frozen_files"],
            storage,
            chapter_id=ch_id,
            chart_notes=db_inputs["chart_notes"],
            vision_enabled=use_vision,
        )
        items, model_used, _usage, final_ctx = await _call_and_validate_eval(
            db_inputs,
            attachment_summaries=attachment_summaries,
            vision_images=vision_images,
            vision_enabled=use_vision,
            api_key=api_key,
            base_url=base_url,
            eval_model=eval_model,
            settings=settings,
        )
        evidence_snapshot_record = final_ctx["evidence_snapshot_record"]
    except UpstreamQueueFullError as exc:
        logger.warning("Manual AI eval queue full submission=%s run=%s", submission_id, (run_id or "")[:8])
        await run_in_threadpool(_manual_eval_fail_persist, "AI 评价并发繁忙，已保留服务端核验得分，请稍后重试。", 503, "QUEUE_FULL")
        return JSONResponse(status_code=503, content={"ok": False, "error": "AI_BUSY", "message": str(exc)})
    except UpstreamHttpError as exc:
        logger.warning("Manual AI eval HTTP %s submission=%s run=%s", exc.code, submission_id, (run_id or "")[:8])
        fallback_rec = await run_in_threadpool(
            _manual_eval_fail_persist,
            f"DeepSeek 评价服务暂不可用（HTTP {exc.code}），已先保留服务端核验得分，请稍后重试。",
            502,
        )
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "error": "UPSTREAM_HTTP_ERROR",
                "status": exc.code,
                "deterministicItems": deterministic_items,
                "record": fallback_rec,
                "message": "DeepSeek 评价服务暂不可用，服务端确定性得分已保留，请稍后重试。",
            },
        )
    except (ValueError, TypeError, KeyError) as exc:
        logger.warning(
            "Manual AI eval invalid reply submission=%s run=%s err=%s detail=%s",
            submission_id,
            (run_id or "")[:8],
            type(exc).__name__,
            str(exc)[:160],
        )
        fallback_rec = await run_in_threadpool(
            _manual_eval_fail_persist,
            "AI 模型返回结果未通过校验，已先保留服务端核验得分（门槛/规范阅读），请重试。",
            502,
        )
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "error": "INVALID_AI_SCORES",
                "deterministicItems": deterministic_items,
                "record": fallback_rec,
                "message": "AI 结果未通过逐项证据或分值校验，服务端确定性得分已保留，请重试。",
            },
        )
    except Exception as exc:
        logger.warning("Manual AI eval error submission=%s run=%s err=%s", submission_id, (run_id or "")[:8], type(exc).__name__)
        fallback_rec = await run_in_threadpool(
            _manual_eval_fail_persist,
            "DeepSeek 评价连接异常，已先保留服务端核验得分，请稍后重试。",
            502,
        )
        return JSONResponse(
            status_code=502,
            content={
                "ok": False,
                "error": "UPSTREAM_ERROR",
                "deterministicItems": deterministic_items,
                "record": fallback_rec,
                "message": "DeepSeek 评价连接异常，服务端确定性得分已保留，请稍后重试。",
            },
        )

    # Phase 3: fresh DB session off event loop — lock user, populate_existing, verify run generation & persist
    def _phase3_manual():
        with session_factory() as db:
            sub_row = db.scalar(select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id))
            if sub_row is None:
                return "not_found", None
            saved_rec = _upsert_ai_assessment(
                db,
                submission=sub_row,
                rubric_ver=rubric_ver,
                items=items,
                model_used=model_used,
                authoritative_process=evidence_snapshot_record,
                supplement=eval_payload["supplement"],
                evaluator_user_id=user.id,
                ai_eval_status="completed",
                ai_eval_message=(
                    "上游模型暂不支持图片直读，已自动降级为纯文本循证评价。"
                    if final_ctx.get("vision_fallback")
                    else None
                ),
                expected_run_id=run_id,
            )
            if saved_rec is None:
                still_exists = db.get(Submission, submission_id) is not None
                return ("superseded" if still_exists else "not_found"), None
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
            return "ok", saved_rec

    p3_status, saved_record = await run_in_threadpool(_phase3_manual)
    if p3_status == "not_found":
        return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND", "message": "呈卷或学生账号已不存在。"})
    if p3_status == "superseded":
        return JSONResponse(
            status_code=409,
            content={
                "ok": False,
                "error": "EVAL_SUPERSEDED",
                "message": "本次评价已被更新的评价任务取代，请刷新查看最新结果。",
            },
        )

    return {
        "ok": True,
        "provider": "deepseek",
        "model": model_used,
        "items": items,
        "version": rubric_ver,
        "record": saved_record,
        "visionFallback": bool(final_ctx.get("vision_fallback")),
        "visionIncludedCount": int(evidence_snapshot_record.get("visionIncludedCount") or 0),
        "attachmentSummaries": evidence_snapshot_record["attachmentSummaries"],
        "platformAiAudit": evidence_snapshot_record["platformAiAudit"],
    }
