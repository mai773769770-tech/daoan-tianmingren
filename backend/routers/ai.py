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
    messages_have_image_parts,
    model_supports_vision,
    resolve_ai_config,
    sanitize_history,
    strip_multimodal_images,
)
from backend.assessment_engine import (
    build_eval_messages,
    compute_deterministic_items,
    has_authoritative_reading_record,
    items_for,
    load_rubric_schema,
    validate_ai_eval_reply,
)
from backend.config import Settings
from backend.deps import get_ai_cache, get_app_settings, get_current_user, get_db, get_storage, require_roles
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
                content={"ok": False, "error": "GATE_LOCKED", "message": f"服务端核验：尚未通过卷{chapter_id}资质门槛（答对 ≥ 3 题解锁老猴子，每题 2 分），老猴子法器处于铜锁状态。"},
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
    storage: Optional[StorageBackend] = None,
    supplement: str = "",
    rubric_version: Optional[str] = None,
    vision_enabled: bool = True,
) -> Dict[str, Any]:
    """Assemble authoritative evidence strictly from DB & storage for both manual and auto AI evaluation."""
    authoritative_process: Dict[str, Any] = dict(submission.process_snapshot or {})
    server_reading: Optional[Dict[str, Any]] = None
    gate_source = "sealed"

    prog_row = db.scalar(
        select(ChapterProgress).where(
            ChapterProgress.user_id == submission.user_id,
            ChapterProgress.chapter_id == submission.chapter_id,
        )
    )
    if submission.chapter_id in (2, 4, 6):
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

    # 1. Aggregate server ai_audit_logs platform invocation stats (up to submission time)
    ai_audit_summary = summarize_platform_ai_audit(
        db,
        user_id=submission.user_id,
        chapter_id=int(submission.chapter_id),
        until_dt=submission.submitted_at,
    )

    # 2. Safely extract readable text/structure AND bounded multimodal vision images from bound submission_files
    bound_files = list(submission.files or [])
    chart_notes = build_ch5_chart_meta_notes(authoritative_process) if int(submission.chapter_id) == 5 else {}
    attachment_summaries = extract_submission_files(
        bound_files,
        storage,
        meta_notes_by_file_id=chart_notes,
    )
    vision_status_by_file_id: Dict[str, Dict[str, Any]] = {}
    vision_images = prepare_vision_images(
        bound_files,
        storage,
        chapter_id=int(submission.chapter_id),
        status_by_file_id=vision_status_by_file_id,
    )
    apply_vision_statuses_to_summaries(
        attachment_summaries,
        vision_status_by_file_id,
        vision_enabled=vision_enabled,
    )

    # 3. Build clean, Chinese-labeled structured evidence package (replaces raw messy snapshot dump)
    structured_evidence = build_structured_evidence(
        int(submission.chapter_id),
        authoritative_process,
        server_progress=prog_row,
        server_reading=server_reading,
        ai_audit_summary=ai_audit_summary,
        attachment_summaries=attachment_summaries,
        submitted_at=submission.submitted_at,
    )

    # 4. Compute deterministic items (6-chapter gate + Ch4 reading) independently BEFORE calling LLM
    deterministic_items = compute_deterministic_items(
        int(submission.chapter_id),
        authoritative_process,
        server_reading=server_reading,
        gate_source=gate_source,
    )

    schema = load_rubric_schema()
    eval_payload: Dict[str, Any] = {
        "version": rubric_version or schema["version"],
        "chapterId": int(submission.chapter_id),
        "process": authoritative_process,
        "supplement": str(supplement or "")[:20000],
    }

    # Compact sanitized evidence snapshot to persist on Assessment row (NEVER store raw base64 dataUrl in DB!)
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
        for img in vision_images
    ]
    evidence_snapshot_record = {
        "evidenceBuilderVersion": "v3-multimodal-aligned",
        "gateSource": gate_source,
        "platformAiAudit": ai_audit_summary,
        "attachmentSummaries": sanitized_attachments,
        "visionImages": vision_meta,
        "structuredEvidence": structured_evidence,
    }
    return {
        "authoritative_process": authoritative_process,
        "server_reading": server_reading,
        "gate_source": gate_source,
        "ai_audit_summary": ai_audit_summary,
        "attachment_summaries": attachment_summaries,
        "vision_images": vision_images,
        "structured_evidence": structured_evidence,
        "deterministic_items": deterministic_items,
        "evidence_snapshot_record": evidence_snapshot_record,
        "eval_payload": eval_payload,
        "schema": schema,
    }


def _build_deterministic_only_items(
    chapter_id: int,
    deterministic_items: Dict[str, Dict[str, Any]],
) -> Dict[str, Dict[str, Any]]:
    """Build full AI seat item map preserving server-computed deterministic scores when LLM fails."""
    out: Dict[str, Dict[str, Any]] = {}
    for spec in items_for(chapter_id, "ai"):
        iid = spec["id"]
        if iid in deterministic_items:
            out[iid] = deterministic_items[iid]
        else:
            out[iid] = {
                "score": None,
                "evidence": "AI 模型本次暂未返回有效评阅，本项暂待重评（服务端核验项已独立保留）。",
            }
    return out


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
    submission.ai_eval_status = ai_eval_status
    submission.ai_eval_message = ai_eval_message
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
) -> Optional[Dict[str, Any]]:
    """Save deterministic gate/reading scores when LLM fails so stable scores are never lost."""
    has_scored_det = any(v.get("score") is not None for v in deterministic_items.values())
    if not has_scored_det:
        return None
    existing = db.scalar(
        select(Assessment).where(
            Assessment.user_id == submission.user_id,
            Assessment.chapter_id == submission.chapter_id,
            Assessment.submission_id == submission.id,
            Assessment.rubric_version == rubric_ver,
            Assessment.seat == "ai",
        )
    )
    if existing is not None:
        # Never overwrite an existing richer AI seat (e.g., during a failed manual re-eval)
        existing_scored = sum(
            1 for v in (existing.items or {}).values() if isinstance(v, dict) and v.get("score") is not None
        )
        det_scored = sum(1 for v in deterministic_items.values() if v.get("score") is not None)
        if existing_scored >= det_scored:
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
    )


async def run_auto_ai_evaluation(
    submission_id: str,
    *,
    session_factory,
    settings: Settings,
    ai_cache: AiConfigCache,
    storage: Optional[StorageBackend] = None,
) -> None:
    """Background task triggered after student submission commits. Never blocks submission or writes fake scores."""
    t0 = time.monotonic()
    ch_id: Optional[int] = None
    rubric_ver = load_rubric_schema()["version"]
    deterministic_items: Dict[str, Dict[str, Any]] = {}
    evidence_snapshot_record: Dict[str, Any] = {}
    try:
        with session_factory() as db:
            submission = db.scalar(
                select(Submission)
                .options(joinedload(Submission.user), joinedload(Submission.files))
                .where(Submission.id == submission_id)
            )
            if submission is None:
                return
            ch_id = int(submission.chapter_id)
            schema = load_rubric_schema()
            rubric_ver = schema["version"]

            # Avoid duplicate work if AI seat already completely evaluated
            existing_ai = db.scalar(
                select(Assessment).where(
                    Assessment.submission_id == submission.id,
                    Assessment.rubric_version == rubric_ver,
                    Assessment.seat == "ai",
                )
            )
            if existing_ai is not None and submission.ai_eval_status == "completed":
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

            use_vision = model_supports_vision(cfg.eval_model, cfg.base_url)
            ctx = _prepare_authoritative_eval_context(
                db,
                submission,
                storage=storage,
                supplement="",
                rubric_version=rubric_ver,
                vision_enabled=use_vision,
            )
            server_reading = ctx["server_reading"]
            gate_source = ctx["gate_source"]
            eval_payload = ctx["eval_payload"]
            structured_evidence = ctx["structured_evidence"]
            vision_images = ctx["vision_images"]
            deterministic_items = ctx["deterministic_items"]
            evidence_snapshot_record = ctx["evidence_snapshot_record"]

            messages = build_eval_messages(
                eval_payload,
                server_reading=server_reading,
                structured_evidence=structured_evidence,
                vision_images=vision_images,
                enable_vision=use_vision,
            )
            submission.ai_eval_status = "running"
            submission.ai_eval_message = "正在执行 DeepSeek 自动循证评价…"
            db.commit()

            # Snapshot config values before releasing DB session during network I/O
            api_key = cfg.api_key
            base_url = cfg.base_url
            eval_model = cfg.eval_model
            eval_timeout = 75.0 if messages_have_image_parts(messages) else 60.0

        # Perform upstream network call without holding a DB session open
        try:
            reply, model_used, _usage = await call_deepseek_chat_async(
                api_key,
                messages,
                base_url=base_url,
                model=eval_model,
                temperature=0.2,
                max_tokens=1600,
                timeout=eval_timeout,
                allowed_hosts=settings.ai_allowed_hosts,
                allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                trust_env=settings.httpx_trust_env,
            )
        except UpstreamHttpError as exc:
            if exc.code == 400 and messages_have_image_parts(messages):
                reply, model_used, _usage = await call_deepseek_chat_async(
                    api_key,
                    strip_multimodal_images(messages),
                    base_url=base_url,
                    model=eval_model,
                    temperature=0.2,
                    max_tokens=1600,
                    timeout=60.0,
                    allowed_hosts=settings.ai_allowed_hosts,
                    allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                    trust_env=settings.httpx_trust_env,
                )
            else:
                raise
        items = validate_ai_eval_reply(
            reply,
            eval_payload,
            server_reading=server_reading,
            gate_source=gate_source,
        )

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
                authoritative_process=evidence_snapshot_record,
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
        # Preserve deterministic gate/reading scores without writing fake LLM scores or exposing secrets
        try:
            with session_factory() as db:
                submission = db.scalar(
                    select(Submission).options(joinedload(Submission.user)).where(Submission.id == submission_id)
                )
                if submission is not None and submission.ai_eval_status != "completed":
                    if isinstance(exc, UpstreamQueueFullError):
                        fail_msg = "AI 评价并发繁忙，已保留服务端核验分，可稍后一键重试补全其余项。"
                    elif isinstance(exc, UpstreamHttpError):
                        fail_msg = f"DeepSeek 上游暂不可用（HTTP {exc.code}），已保留服务端核验分，可由教师手动触发重试。"
                    else:
                        fail_msg = "自动 AI 评价暂未完成，已保留服务端核验分（若有），可由教师一键触发重试。"

                    saved_det = _persist_deterministic_fallback_if_needed(
                        db,
                        submission=submission,
                        rubric_ver=rubric_ver,
                        deterministic_items=deterministic_items,
                        evidence_snapshot=evidence_snapshot_record,
                        supplement="",
                        evaluator_user_id=None,
                        status_message=fail_msg,
                    )
                    if saved_det is None:
                        submission.ai_eval_status = "failed"
                        submission.ai_eval_message = fail_msg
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
    storage: StorageBackend = Depends(get_storage),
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
        select(Submission)
        .options(joinedload(Submission.user), joinedload(Submission.files))
        .where(Submission.id == submission_id)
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

    cfg = ai_cache.get(db, settings)
    use_vision = model_supports_vision(cfg.eval_model, cfg.base_url)

    ctx = _prepare_authoritative_eval_context(
        db,
        submission,
        storage=storage,
        supplement=str(payload.get("supplement") or ""),
        rubric_version=payload.get("version") or None,
        vision_enabled=use_vision,
    )
    server_reading = ctx["server_reading"]
    gate_source = ctx["gate_source"]
    eval_payload = ctx["eval_payload"]
    structured_evidence = ctx["structured_evidence"]
    vision_images = ctx["vision_images"]
    deterministic_items = ctx["deterministic_items"]
    evidence_snapshot_record = ctx["evidence_snapshot_record"]
    schema = ctx["schema"]
    rubric_ver = schema["version"]

    try:
        messages = build_eval_messages(
            eval_payload,
            server_reading=server_reading,
            structured_evidence=structured_evidence,
            vision_images=vision_images,
            enable_vision=use_vision,
        )
    except (ValueError, TypeError, KeyError) as exc:
        return JSONResponse(
            status_code=400,
            content={"ok": False, "error": "INVALID_EVALUATION", "message": str(exc) or "量表版本、卷次或过程证据无效，请刷新并核对。"},
        )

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
    eval_timeout = 75.0 if messages_have_image_parts(messages) else 60.0
    try:
        try:
            reply, model_used, _usage = await call_deepseek_chat_async(
                cfg.api_key,
                messages,
                base_url=cfg.base_url,
                model=cfg.eval_model,
                temperature=0.2,
                max_tokens=1600,
                timeout=eval_timeout,
                allowed_hosts=settings.ai_allowed_hosts,
                allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                trust_env=settings.httpx_trust_env,
            )
        except UpstreamHttpError as exc:
            if exc.code == 400 and messages_have_image_parts(messages):
                reply, model_used, _usage = await call_deepseek_chat_async(
                    cfg.api_key,
                    strip_multimodal_images(messages),
                    base_url=cfg.base_url,
                    model=cfg.eval_model,
                    temperature=0.2,
                    max_tokens=1600,
                    timeout=60.0,
                    allowed_hosts=settings.ai_allowed_hosts,
                    allow_proxy_fake_ip=settings.proxy_fake_ip_allowed,
                    trust_env=settings.httpx_trust_env,
                )
            else:
                raise
        items = validate_ai_eval_reply(
            reply,
            eval_payload,
            server_reading=server_reading,
            gate_source=gate_source,
        )
    except UpstreamQueueFullError as exc:
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=503, blocked_reason="QUEUE_FULL", provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        return JSONResponse(status_code=503, content={"ok": False, "error": "AI_BUSY", "message": str(exc)})
    except UpstreamHttpError as exc:
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        fallback_rec = _persist_deterministic_fallback_if_needed(
            db,
            submission=submission,
            rubric_ver=rubric_ver,
            deterministic_items=deterministic_items,
            evidence_snapshot=evidence_snapshot_record,
            supplement=eval_payload["supplement"],
            evaluator_user_id=user.id,
            status_message=f"DeepSeek 评价服务暂不可用（HTTP {exc.code}），已先保留服务端核验得分，请稍后重试。",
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
    except (ValueError, TypeError, KeyError):
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        fallback_rec = _persist_deterministic_fallback_if_needed(
            db,
            submission=submission,
            rubric_ver=rubric_ver,
            deterministic_items=deterministic_items,
            evidence_snapshot=evidence_snapshot_record,
            supplement=eval_payload["supplement"],
            evaluator_user_id=user.id,
            status_message="AI 模型返回结果未通过校验，已先保留服务端核验得分（门槛/规范阅读），请重试。",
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
    except Exception:
        _record_audit(db, user=user, action="evaluate", chapter_id=ch_id, status_code=502, provider="deepseek", model=cfg.eval_model, latency_ms=int((time.monotonic() - t0) * 1000))
        fallback_rec = _persist_deterministic_fallback_if_needed(
            db,
            submission=submission,
            rubric_ver=rubric_ver,
            deterministic_items=deterministic_items,
            evidence_snapshot=evidence_snapshot_record,
            supplement=eval_payload["supplement"],
            evaluator_user_id=user.id,
            status_message="DeepSeek 评价连接异常，已先保留服务端核验得分，请稍后重试。",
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

    saved_record = _upsert_ai_assessment(
        db,
        submission=submission,
        rubric_ver=rubric_ver,
        items=items,
        model_used=model_used,
        authoritative_process=evidence_snapshot_record,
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
        "attachmentSummaries": evidence_snapshot_record["attachmentSummaries"],
        "platformAiAudit": evidence_snapshot_record["platformAiAudit"],
    }
