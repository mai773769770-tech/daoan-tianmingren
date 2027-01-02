"""Formal versioned chapter submission endpoints (Chapters 1-6, no class isolation)."""
from __future__ import annotations

import asyncio
from contextlib import suppress
import logging
import os
import re
import shutil
import tempfile
import threading
import time
import unicodedata
import uuid
import zipfile
from datetime import timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import anyio
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.ai_service import AiConfigCache, resolve_ai_config
from backend.assessment_engine import (
    build_deterministic_ai_seat_items,
    compute_deterministic_items,
    gate_points,
    load_rubric_schema,
)
from backend.config import Settings
from backend.deps import get_ai_cache, get_app_settings, get_current_user, get_db, get_storage, require_roles
from backend.evidence_builder import build_readable_submission, summarize_platform_ai_audit
from backend.models import Assessment, ChapterProgress, ReadingRecord, Submission, SubmissionFile, User, utcnow
from backend.routers.ai import run_auto_ai_evaluation
from backend.storage import LocalDiskStorage, StorageBackend

logger = logging.getLogger(__name__)
from backend.routers.files import _detect_api_prefix, build_content_disposition, serialize_file
from backend.routers.progress import (
    CH4_STANDARD_CODE,
    GATE_AUTHORITY_SOURCE,
    _iso_utc,
    _serialize_reading,
    is_authoritative_gate_record,
)

router = APIRouter(prefix="/submissions", tags=["submissions"])

CHAPTER_TITLES = {
    1: "卷一 · 五洲观澜",
    2: "卷二 · 守望归途",
    3: "卷三 · 智行合一",
    4: "卷四 · 把脉通衢",
    5: "卷五 · 鉴往知来",
    6: "卷六 · 审患护安",
}

CH6_REQUIRED_PACKETS = ("red", "blue", "green", "yellow")
CH6_REQUIRED_HEARINGS = ("design", "public")
CH6_REQUIRED_MEASURES = ("M1", "M2", "M3")
CH6_VALID_BANDS = {"A", "B", "C", "D"}
CH6_VALID_AUDIT_ELEMENTS = {
    "accident", "geometry", "measures", "priority", "speed",
    "cost", "driver", "tolerance", "visionzero",
}
CH6_REQUIRED_QUESTIONS = (
    "p1", "p2", "p3", "p4",
    "e1", "e2", "e3",
    "m1", "m2", "m3", "m4",
    "v1", "v2", "v3",
)


def _validate_ch6_process_snapshot(
    process_data: Dict[str, Any],
    *,
    server_med: Optional[Dict[str, Any]] = None,
) -> List[str]:
    """Authoritative server-side completeness predicate for Chapter 6 formal submissions."""
    missing: List[str] = []
    evidence = process_data.get("evidence") if isinstance(process_data.get("evidence"), dict) else {}
    for pkt in CH6_REQUIRED_PACKETS:
        entry = evidence.get(pkt) if isinstance(evidence.get(pkt), dict) else {}
        cards = entry.get("cards") if isinstance(entry.get("cards"), list) else []
        if not entry.get("savedAt") or not any(str(c or "").strip() for c in cards):
            missing.append(f"四色取证({pkt})未封存")

    citations = process_data.get("citations") if isinstance(process_data.get("citations"), list) else []
    if not citations:
        missing.append("查规核验进度未记录")

    hearings = process_data.get("hearings") if isinstance(process_data.get("hearings"), list) else []
    hearing_ids = {str(h.get("id") or "").strip() for h in hearings if isinstance(h, dict)}
    for hid in CH6_REQUIRED_HEARINGS:
        if hid not in hearing_ids:
            missing.append(f"三方听证({hid})未提交留痕")

    verdicts = process_data.get("verdicts") if isinstance(process_data.get("verdicts"), dict) else {}
    valid_categories: List[str] = []
    for mid in CH6_REQUIRED_MEASURES:
        v = verdicts.get(mid) if isinstance(verdicts.get(mid), dict) else {}
        band = str(v.get("band") or "").strip().upper()
        reason = str(v.get("reason") or "").strip()
        if band not in CH6_VALID_BANDS or not reason:
            missing.append(f"四档裁决({mid})未落判或缺少依据")
        cat = str(v.get("category") or "").strip()
        if not cat or cat not in CH6_VALID_AUDIT_ELEMENTS:
            missing.append(f"四档裁决({mid})缺少有效典型问题类别")
        else:
            valid_categories.append(cat)
    if len(valid_categories) == len(CH6_REQUIRED_MEASURES) and len(set(valid_categories)) < len(CH6_REQUIRED_MEASURES):
        missing.append("四档裁决三项措施的典型问题类别重复")

    chain_answers = process_data.get("chainAnswers") if isinstance(process_data.get("chainAnswers"), dict) else {}
    missing_qs = [qid for qid in CH6_REQUIRED_QUESTIONS if not str(chain_answers.get(qid) or "").strip()]
    if missing_qs:
        missing.append(f"随关问题未完整作答({','.join(missing_qs)})")

    solemn = process_data.get("solemn") if isinstance(process_data.get("solemn"), dict) else {}
    if solemn.get("completed") is not True:
        missing.append("三十秒肃穆尚未完成")

    # Authoritative server-side solemn completion check: client cannot forge solemn.completed=true while
    # server has not confirmed >=30s solemn completion or is still locked in ch6_solemn.
    srv_med = server_med if isinstance(server_med, dict) else {}
    if srv_med.get("ch6SolemnCompleted") is not True or srv_med.get("ch6NoAiMode") == "ch6_solemn":
        missing.append("服务端尚未确认三十秒肃穆完成")

    if not str(process_data.get("soul") or "").strip():
        missing.append("《生命判决书》尚未书写")

    return missing


class CreateSubmissionRequest(BaseModel):
    chapter_id: int = Field(..., ge=1, le=6)
    chapter_title: Optional[str] = Field(None, max_length=120)
    submission_kind: str = Field("chapter-work", max_length=40)
    idempotency_key: Optional[str] = Field(None, max_length=80)
    process_snapshot: Dict[str, Any] = Field(default_factory=dict)
    file_ids: List[str] = Field(default_factory=list, max_length=30)


def serialize_submission(sub: Submission, api_prefix: str = "/api") -> Dict[str, Any]:
    return {
        "id": sub.id,
        "submissionId": sub.id,
        "userId": sub.user_id,
        "studentAccount": sub.user.account if sub.user else "",
        "studentNo": sub.user.account if sub.user else "",
        "studentId": f"stu_{sub.user.account}" if sub.user else "",
        "studentName": sub.user.name if sub.user else "",
        "chapterId": sub.chapter_id,
        "chapterTitle": sub.chapter_title or CHAPTER_TITLES.get(sub.chapter_id, f"卷{sub.chapter_id}"),
        "version": sub.version,
        "submissionKind": sub.submission_kind,
        "process": sub.process_snapshot or {},
        "files": [serialize_file(f, api_prefix) for f in (sub.files or [])],
        "submittedAt": _iso_utc(sub.submitted_at),
        "viewedAt": _iso_utc(sub.viewed_at),
        "aiEvalStatus": sub.ai_eval_status,
        "aiEvalMessage": sub.ai_eval_message,
    }


@router.post("")
def create_submission(
    body: CreateSubmissionRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
    ai_cache: AiConfigCache = Depends(get_ai_cache),
):
    dedup_file_ids = list(dict.fromkeys([fid.strip() for fid in body.file_ids if str(fid or "").strip()]))
    chapter_title = (body.chapter_title or CHAPTER_TITLES.get(body.chapter_id, "")).strip()[:120]
    idem_key = (body.idempotency_key or "").strip()[:80] or None
    prefix = _detect_api_prefix(request)

    if idem_key:
        existing_idem = db.scalar(
            select(Submission)
            .options(joinedload(Submission.user), joinedload(Submission.files))
            .where(
                Submission.user_id == user.id,
                Submission.chapter_id == body.chapter_id,
                Submission.idempotency_key == idem_key,
            )
        )
        if existing_idem is not None:
            return {"ok": True, "idempotentReplay": True, "submission": serialize_submission(existing_idem, prefix)}

    for attempt in range(3):
        try:
            # Serialize with concurrent student deletion & strong-confirm check via user-level row lock
            locked_uid = db.scalar(
                select(User.id)
                .where(User.id == user.id, User.is_active.is_(True))
                .with_for_update()
            )
            if locked_uid is None:
                db.rollback()
                raise HTTPException(
                    status_code=401,
                    detail={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除。"},
                )

            max_ver = db.scalar(
                select(func.max(Submission.version)).where(
                    Submission.user_id == user.id,
                    Submission.chapter_id == body.chapter_id,
                )
            )
            next_ver = int(max_ver or 0) + 1

            process_data = dict(body.process_snapshot or {})
            # P1-1: Server exclusively owns serverMeditation — unconditionally strip any client-forged authority fields!
            process_data.pop("serverMeditation", None)
            if isinstance(process_data.get("meditation"), dict):
                m_clean = dict(process_data["meditation"])
                m_clean.pop("serverVerified", None)
                m_clean.pop("serverElapsedSeconds", None)
                process_data["meditation"] = m_clean
            if isinstance(process_data.get("initialSeal"), dict):
                s_clean = dict(process_data["initialSeal"])
                s_clean.pop("serverVerified", None)
                s_clean.pop("serverElapsedSeconds", None)
                process_data["initialSeal"] = s_clean

            # Always seal authoritative server-side Ch4 JTG B05-2015 reading record.
            # Missing DB record MUST be explicitly sealed as None (pending), NEVER synthesized as verified 0s!
            if body.chapter_id == 4:
                reading = db.scalar(
                    select(ReadingRecord).where(
                        ReadingRecord.user_id == user.id,
                        ReadingRecord.chapter_id == 4,
                        ReadingRecord.standard_code == CH4_STANDARD_CODE,
                    )
                )
                process_data["readStandard"] = _serialize_reading(reading) if reading is not None else None

            # Strictly enforce Scheme A & seal authoritative gate evidence from server ChapterProgress
            # (never trust client body override; low scores 0~2/5 are allowed to submit and scored faithfully,
            #  but bypassing /gate-submit completely without any authoritative 5-question attempt is rejected).
            prog = db.scalar(
                select(ChapterProgress).where(
                    ChapterProgress.user_id == user.id,
                    ChapterProgress.chapter_id == body.chapter_id,
                )
            )
            has_server_gate = is_authoritative_gate_record(prog)
            if not (has_server_gate and prog is not None and prog.gate_graded_at is not None):
                raise HTTPException(
                    status_code=400,
                    detail={
                        "ok": False,
                        "error": "GATE_ATTEMPT_REQUIRED",
                        "message": f"请先完成卷{body.chapter_id}的 5 题门槛资质测试并至少提交 1 次完整作答（低分亦可呈卷并按实分核算），再正式呈卷。",
                    },
                )

            if body.chapter_id in (2, 4, 6):
                process_data["qualification"] = {
                    **dict(prog.gate_data or {}),
                    "passed": bool(prog.gate_passed),
                    "serverScore": prog.gate_score,
                    "serverVerified": True,
                    "gateAuthoritySource": GATE_AUTHORITY_SOURCE,
                    "gateGradedAt": _iso_utc(prog.gate_graded_at),
                }
                process_data["qualPassed"] = bool(prog.gate_passed)
            else:
                process_data["gate"] = {
                    **dict(prog.gate_data or {}),
                    "passed": bool(prog.gate_passed),
                    "serverScore": prog.gate_score,
                    "serverVerified": True,
                    "gateAuthoritySource": GATE_AUTHORITY_SOURCE,
                    "gateGradedAt": _iso_utc(prog.gate_graded_at),
                }
                process_data["gatePassed"] = bool(prog.gate_passed)

            if gate_points(body.chapter_id, process_data) is None:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "ok": False,
                        "error": "GATE_ATTEMPT_REQUIRED",
                        "message": f"卷{body.chapter_id}服务端门槛记录不完整或题库版本已更新，请重新提交 1 次完整 5 题门槛作答后再正式呈卷。",
                    },
                )

            # P1-1: Server-exclusive authoritative meditation archive for Chapters 1, 2, 5, 6
            if body.chapter_id in (1, 2, 5, 6):
                if prog is not None and prog.meditation_sealed_at is not None:
                    srv_med = dict(prog.meditation_data or {})
                    srv_started_iso = _iso_utc(prog.meditation_started_at)
                    srv_sealed_iso = _iso_utc(prog.meditation_sealed_at)
                    srv_started_ms = int(prog.meditation_started_at.replace(tzinfo=timezone.utc).timestamp() * 1000) if prog.meditation_started_at and prog.meditation_started_at.tzinfo is None else (int(prog.meditation_started_at.timestamp() * 1000) if prog.meditation_started_at else None)
                    srv_sealed_ms = int(prog.meditation_sealed_at.replace(tzinfo=timezone.utc).timestamp() * 1000) if prog.meditation_sealed_at and prog.meditation_sealed_at.tzinfo is None else (int(prog.meditation_sealed_at.timestamp() * 1000) if prog.meditation_sealed_at else None)
                    srv_elapsed = srv_med.get("serverElapsedSeconds")
                    if srv_elapsed is None and srv_started_ms is not None and srv_sealed_ms is not None:
                        srv_elapsed = max(0, int((srv_sealed_ms - srv_started_ms) // 1000))
                    srv_notes = srv_med.get("sealedNotes") if isinstance(srv_med.get("sealedNotes"), dict) else (srv_med.get("notes") if isinstance(srv_med.get("notes"), dict) else None)
                    auth_med_record = {
                        "serverVerified": True,
                        "started": srv_started_ms,
                        "sealed": srv_sealed_ms,
                        "startedAt": srv_started_iso,
                        "sealedAt": srv_sealed_iso,
                        "serverElapsedSeconds": int(srv_elapsed) if srv_elapsed is not None else 0,
                        "elapsedSeconds": int(srv_elapsed) if srv_elapsed is not None else 0,
                        "answers": dict(srv_notes) if srv_notes is not None else None,
                    }
                    if srv_notes is not None:
                        auth_med_record["notes"] = dict(srv_notes)
                    process_data["serverMeditation"] = auth_med_record
                    if body.chapter_id == 1:
                        process_data["started"] = srv_started_ms
                        process_data["sealed"] = srv_sealed_ms
                        process_data["serverElapsedSeconds"] = auth_med_record["serverElapsedSeconds"]
                        if srv_notes is not None:
                            process_data["notes"] = dict(srv_notes)
                    elif body.chapter_id in (2, 6):
                        existing_m = dict(process_data.get("meditation") or {}) if isinstance(process_data.get("meditation"), dict) else {}
                        existing_m.update(auth_med_record)
                        if srv_notes is not None:
                            existing_m["notes"] = dict(srv_notes)
                        existing_m["elapsed"] = auth_med_record["serverElapsedSeconds"]
                        process_data["meditation"] = existing_m
                    elif body.chapter_id == 5:
                        process_data["started"] = srv_started_ms
                        existing_seal = dict(process_data.get("initialSeal") or {}) if isinstance(process_data.get("initialSeal"), dict) else {}
                        existing_seal["at"] = srv_sealed_ms
                        existing_seal["serverVerified"] = True
                        existing_seal["serverElapsedSeconds"] = auth_med_record["serverElapsedSeconds"]
                        if srv_notes is not None:
                            existing_seal["answers"] = dict(srv_notes)
                        process_data["initialSeal"] = existing_seal
                else:
                    # Explicitly mark unverified so clients can NEVER forge serverVerified=true or archive fake server answers!
                    process_data["serverMeditation"] = {
                        "serverVerified": False,
                        "started": None,
                        "sealed": None,
                        "startedAt": None,
                        "sealedAt": None,
                        "serverElapsedSeconds": None,
                        "elapsedSeconds": None,
                        "answers": None,
                    }

            if body.chapter_id == 6:
                # Never persist untrusted client-supplied materialSnapshot HTML/metadata in formal archive
                process_data.pop("materialSnapshot", None)
                server_med6 = dict(prog.meditation_data or {}) if prog is not None else {}
                ch6_missing = _validate_ch6_process_snapshot(process_data, server_med=server_med6)
                if prog is None or prog.meditation_sealed_at is None:
                    ch6_missing.insert(0, "服务端尚未确认卷六独立首判打坐封签")
                if ch6_missing:
                    raise HTTPException(
                        status_code=400,
                        detail={
                            "ok": False,
                            "error": "CH6_INCOMPLETE_SUBMISSION",
                            "message": "卷六尚有未完成环节，补齐后方可正式呈卷：" + "；".join(ch6_missing),
                            "missing": ch6_missing,
                        },
                    )

            if dedup_file_ids:
                files_to_bind = list(
                    db.scalars(
                        select(SubmissionFile).where(
                            SubmissionFile.id.in_(dedup_file_ids),
                            SubmissionFile.user_id == user.id,
                        )
                    ).all()
                )
                found_ids = {f.id for f in files_to_bind}
                missing = [fid for fid in dedup_file_ids if fid not in found_ids]
                if missing:
                    raise HTTPException(
                        status_code=400,
                        detail={"ok": False, "error": "INVALID_FILE_IDS", "message": "包含无效或不属于本人的附件。"},
                    )
                for f in files_to_bind:
                    if int(f.chapter_id) != int(body.chapter_id):
                        raise HTTPException(
                            status_code=400,
                            detail={
                                "ok": False,
                                "error": "FILE_CHAPTER_MISMATCH",
                                "message": f"附件「{f.original_name}」归属卷{f.chapter_id}，不能绑定到卷{body.chapter_id}呈卷。",
                            },
                        )
                    if f.submission_id is not None:
                        raise HTTPException(
                            status_code=409,
                            detail={
                                "ok": False,
                                "error": "FILE_ALREADY_BOUND",
                                "message": f"附件「{f.original_name}」已绑定到其他呈卷记录，不可重复绑定。",
                            },
                        )

            sub = Submission(
                id=f"ch{body.chapter_id}-{uuid.uuid4().hex[:16]}",
                user_id=user.id,
                chapter_id=body.chapter_id,
                version=next_ver,
                chapter_title=chapter_title,
                submission_kind=(body.submission_kind or "chapter-work").strip()[:40],
                idempotency_key=idem_key,
                process_snapshot=process_data,
                submitted_at=utcnow(),
            )
            db.add(sub)
            db.flush()

            # Formal Ch6 submission releases any active solemn/soul-write AI seal on server ChapterProgress
            if body.chapter_id == 6 and prog is not None:
                med6 = dict(prog.meditation_data or {})
                if med6.get("ch6NoAiActive") or med6.get("ch6NoAiMode"):
                    med6["ch6NoAiActive"] = False
                    med6["ch6NoAiMode"] = None
                    med6["ch6SolemnCompleted"] = True
                    prog.meditation_data = med6
                    prog.updated_at = utcnow()

            if dedup_file_ids:
                # Conditional SQL UPDATE guards against concurrent double-bind / delete race
                bind_res = db.execute(
                    update(SubmissionFile)
                    .where(
                        SubmissionFile.id.in_(dedup_file_ids),
                        SubmissionFile.user_id == user.id,
                        SubmissionFile.chapter_id == body.chapter_id,
                        SubmissionFile.submission_id.is_(None),
                    )
                    .values(submission_id=sub.id)
                )
                if bind_res.rowcount != len(dedup_file_ids):
                    db.rollback()
                    raise HTTPException(
                        status_code=409,
                        detail={
                            "ok": False,
                            "error": "FILE_ALREADY_BOUND",
                            "message": "部分附件在提交过程中已被其他呈卷绑定或移除，请刷新后重试。",
                        },
                    )

            # Determine AI runtime availability & persist deterministic gate/reading scores
            # inside the SAME submission transaction so student/teacher workbenches immediately
            # display server-verified scores even when DeepSeek is unconfigured or disabled.
            should_enqueue_ai = False
            try:
                cfg = resolve_ai_config(db, settings)
                if not cfg.enabled:
                    sub.ai_eval_status = "disabled"
                    sub.ai_eval_message = "教师已暂停平台 DeepSeek 服务；服务端核验分已先行落库，其余主观项暂为待补。"
                    pending_item_ev = "教师已暂停平台 DeepSeek 服务，本项暂待恢复后补评（服务端核验项已先行落库）。"
                elif not cfg.api_key:
                    sub.ai_eval_status = "unconfigured"
                    sub.ai_eval_message = "尚未配置 DeepSeek API Key；服务端核验分已先行落库，其余主观项暂为待补。"
                    pending_item_ev = "尚未配置 DeepSeek API Key，本项暂待配置后补评（服务端核验项已先行落库）。"
                else:
                    sub.ai_eval_status = "queued"
                    sub.ai_eval_message = "服务端核验分已先行落库，已自动提交 DeepSeek 后台补评其余主观项。"
                    pending_item_ev = "正在排队等待 DeepSeek 后台循证评定（服务端核验项已先行落库）。"
                    should_enqueue_ai = True
            except Exception as exc:
                logger.warning("Failed to resolve AI config during submission %s: %s", sub.id, type(exc).__name__)
                sub.ai_eval_status = "unconfigured"
                sub.ai_eval_message = "AI 配置读取异常；服务端核验分已先行落库，其余主观项暂为待补。"
                pending_item_ev = "AI 服务暂不可用，本项暂待补评（服务端核验项已先行落库）。"

            schema = load_rubric_schema()
            det_items = compute_deterministic_items(
                body.chapter_id,
                process_data,
                server_reading=process_data.get("readStandard") if body.chapter_id == 4 else None,
                gate_source="sealed",
            )
            if any(v.get("score") is not None for v in det_items.values()):
                now_ts = utcnow()
                initial_ai_items = build_deterministic_ai_seat_items(
                    body.chapter_id,
                    det_items,
                    pending_evidence=pending_item_ev,
                )
                db.add(
                    Assessment(
                        user_id=sub.user_id,
                        chapter_id=sub.chapter_id,
                        submission_id=sub.id,
                        submission_version=sub.version,
                        rubric_version=schema["version"],
                        seat="ai",
                        status="submitted",
                        items=initial_ai_items,
                        reflection="",
                        evaluator_user_id=None,
                        evaluator_account="server",
                        evaluator_name="服务端核验",
                        ai_model="server-deterministic",
                        evidence_snapshot={
                            "evidenceBuilderVersion": "v3-deterministic-seed",
                            "gateSource": "sealed",
                        },
                        supplement_text="",
                        history=[],
                        submitted_at=now_ts,
                    )
                )

            db.commit()

            # Trigger automatic background AI evidence-based evaluation after atomic commit.
            if should_enqueue_ai:
                try:
                    background_tasks.add_task(
                        run_auto_ai_evaluation,
                        sub.id,
                        session_factory=request.app.state.session_factory,
                        settings=settings,
                        ai_cache=ai_cache,
                        storage=request.app.state.storage,
                    )
                except Exception as exc:
                    logger.warning("Failed to enqueue auto AI eval for submission %s: %s", sub.id, type(exc).__name__)
                    try:
                        sub.ai_eval_status = "failed"
                        sub.ai_eval_message = "后台 AI 任务入队失败，服务端核验分已保留，可由教师手动触发重试。"
                        db.commit()
                    except Exception:
                        db.rollback()

            loaded = db.scalar(
                select(Submission)
                .options(joinedload(Submission.user), joinedload(Submission.files))
                .where(Submission.id == sub.id)
            )
            return {"ok": True, "submission": serialize_submission(loaded, prefix)}
        except IntegrityError:
            db.rollback()
            if idem_key:
                existing_idem = db.scalar(
                    select(Submission)
                    .options(joinedload(Submission.user), joinedload(Submission.files))
                    .where(
                        Submission.user_id == user.id,
                        Submission.chapter_id == body.chapter_id,
                        Submission.idempotency_key == idem_key,
                    )
                )
                if existing_idem is not None:
                    return {"ok": True, "idempotentReplay": True, "submission": serialize_submission(existing_idem, prefix)}
            if attempt == 2:
                raise HTTPException(
                    status_code=409,
                    detail={"ok": False, "error": "SUBMISSION_CONFLICT", "message": "呈卷并发冲突，请稍后重试。"},
                )

    raise HTTPException(status_code=409, detail={"ok": False, "error": "SUBMISSION_CONFLICT", "message": "呈卷失败，请重试。"})


@router.get("")
def list_submissions(
    request: Request,
    chapter_id: Optional[int] = Query(None, ge=1, le=6),
    student_account: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Students see only their own submissions; teachers & industry mentors see ALL students' submissions."""
    stmt = (
        select(Submission)
        .options(joinedload(Submission.user), joinedload(Submission.files))
        .order_by(Submission.submitted_at.desc(), Submission.version.desc(), Submission.id.desc())
    )
    if user.role == "student":
        stmt = stmt.where(Submission.user_id == user.id)
    elif student_account:
        clean = student_account.strip()
        if clean.lower().startswith("stu_"):
            clean = clean[4:]
        target = db.scalar(select(User).where(User.account == clean, User.role == "student"))
        if not target:
            return {"ok": True, "submissions": []}
        stmt = stmt.where(Submission.user_id == target.id)

    if chapter_id is not None:
        stmt = stmt.where(Submission.chapter_id == chapter_id)

    rows = db.scalars(stmt).unique().all()
    prefix = _detect_api_prefix(request)
    return {"ok": True, "submissions": [serialize_submission(r, prefix) for r in rows]}


@router.get("/{submission_id}")
def get_submission(
    submission_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sub = db.scalar(
        select(Submission)
        .options(joinedload(Submission.user), joinedload(Submission.files))
        .where(Submission.id == submission_id)
    )
    if not sub:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})
    if user.role == "student" and sub.user_id != user.id:
        raise HTTPException(status_code=403, detail={"ok": False, "error": "FORBIDDEN", "message": "无权查看他人成果。"})
    return {"ok": True, "submission": serialize_submission(sub, _detect_api_prefix(request))}


@router.post("/{submission_id}/view")
def mark_submission_viewed(
    submission_id: str,
    staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
):
    sub_uid = db.scalar(select(Submission.user_id).where(Submission.id == submission_id))
    if sub_uid is None:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})

    # Serialize with concurrent student deletion using the unified user-level row lock
    locked_uid = db.scalar(select(User.id).where(User.id == int(sub_uid)).with_for_update())
    if locked_uid is None:
        db.rollback()
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷或学生账号已不存在。"})

    sub = db.scalar(
        select(Submission)
        .where(Submission.id == submission_id)
        .execution_options(populate_existing=True)
    )
    if sub is None:
        db.rollback()
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})

    if sub.viewed_at is None:
        sub.viewed_at = utcnow()
        sub.viewed_by = staff.id
    viewed_iso = _iso_utc(sub.viewed_at)
    db.commit()
    return {"ok": True, "viewedAt": viewed_iso}


_ZIP_STORED_EXTS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif",
    ".mp3", ".m4a", ".ogg", ".aac", ".mp4", ".webm",
    ".pdf", ".docx", ".pptx", ".xlsx", ".zip", ".xmind",
}
_WIN_RESERVED_DEVICE_NAMES = frozenset(
    {"CON", "PRN", "AUX", "NUL"}
    | {f"COM{i}" for i in range(1, 10)}
    | {f"LPT{i}" for i in range(1, 10)}
)
_ZIP_MAX_MEMBER_UTF8_BYTES = 180
_ZIP_MAX_CONCURRENCY = 2
_ZIP_PACK_SEMAPHORE = threading.BoundedSemaphore(_ZIP_MAX_CONCURRENCY)
_ZIP_MAX_TOTAL_BYTES = 512 * 1024 * 1024  # 512 MiB per archive
_ZIP_DISK_RESERVE_BYTES = 256 * 1024 * 1024  # 256 MiB free-space safety headroom
_ZIP_STREAM_CHUNK_BYTES = 64 * 1024  # 64 KiB streaming chunk
_ZIP_TMP_PREFIX = "daoan-zip-"
_ZIP_TMP_SUFFIX = ".zip"
_ZIP_SWEEP_LOCK = threading.Lock()
_LAST_ZIP_SWEEP_AT = 0.0


def _truncate_utf8(text: str, max_bytes: int) -> str:
    if max_bytes <= 0 or not text:
        return ""
    encoded = text.encode("utf-8")
    if len(encoded) <= max_bytes:
        return text
    out_chars: List[str] = []
    used = 0
    for ch in text:
        ch_len = len(ch.encode("utf-8"))
        if used + ch_len > max_bytes:
            break
        out_chars.append(ch)
        used += ch_len
    return "".join(out_chars)


def _safe_zip_member_name(original_name: str, seen_lower: set[str], fallback_index: int) -> str:
    """Strictly sanitize archive entry filename for cross-platform safety:
    - NFKC normalization
    - ZIP Slip / path traversal / control-char removal
    - Windows reserved device name & trailing dot/space neutralization
    - UTF-8 <= 180 bytes hard cap preserving extension and collision suffix
    - Post-normalization case-insensitive deduplication
    """
    raw = unicodedata.normalize("NFKC", str(original_name or "")).replace("\\", "/")
    base = raw.rsplit("/", 1)[-1]
    base = re.sub(r"[\x00-\x1f\x7f:/\\*?\"<>|]+", "_", base)
    base = base.strip(" .")
    while ".." in base:
        base = base.replace("..", "_")
    base = base.strip(" .")

    p = Path(base)
    raw_ext = p.suffix.strip(" .")
    if raw_ext and not raw_ext.startswith("."):
        raw_ext = "." + raw_ext
    ext = _truncate_utf8(raw_ext, 16).rstrip(" .")
    if ext == ".":
        ext = ""

    stem = p.stem.strip(" ._")
    stem = stem.rstrip(" .")
    if not stem:
        stem = f"file_{fallback_index}"
    head_token = stem.split(".", 1)[0].upper()
    if head_token in _WIN_RESERVED_DEVICE_NAMES:
        stem = f"_{stem}"

    ext_bytes = len(ext.encode("utf-8"))
    max_base_stem_bytes = max(1, _ZIP_MAX_MEMBER_UTF8_BYTES - ext_bytes)
    base_stem = _truncate_utf8(stem, max_base_stem_bytes).rstrip(" .")
    if not base_stem:
        base_stem = f"file_{fallback_index}"
    if base_stem.split(".", 1)[0].upper() in _WIN_RESERVED_DEVICE_NAMES:
        base_stem = _truncate_utf8(f"_{base_stem}", max_base_stem_bytes).rstrip(" .") or f"file_{fallback_index}"

    candidate = f"{base_stem}{ext}"
    if candidate.lower() not in seen_lower:
        seen_lower.add(candidate.lower())
        return candidate

    suffix_num = 2
    while True:
        suffix = f"_{suffix_num}"
        max_stem_bytes = max(1, _ZIP_MAX_MEMBER_UTF8_BYTES - ext_bytes - len(suffix.encode("utf-8")))
        trimmed = _truncate_utf8(base_stem, max_stem_bytes).rstrip(" .") or f"f{fallback_index}"
        cand = f"{trimmed}{suffix}{ext}"
        if cand.lower() not in seen_lower:
            seen_lower.add(cand.lower())
            return cand
        suffix_num += 1


def _safe_unlink(path: str) -> None:
    try:
        os.unlink(path)
    except OSError:
        pass


def cleanup_stale_zip_temp_files(max_age_seconds: int = 3600, tmp_dir: Optional[str] = None) -> int:
    """Best-effort sweep of orphaned daoan-zip-*.zip temp files older than max_age_seconds (e.g. after SIGKILL)."""
    target_dir = Path(tmp_dir or tempfile.gettempdir())
    if not target_dir.is_dir():
        return 0
    cutoff = time.time() - max(0, int(max_age_seconds))
    removed = 0
    try:
        for entry in target_dir.iterdir():
            name = entry.name
            if not (name.startswith(_ZIP_TMP_PREFIX) and name.endswith(_ZIP_TMP_SUFFIX)):
                continue
            try:
                if entry.is_file() and entry.stat().st_mtime < cutoff:
                    entry.unlink(missing_ok=True)
                    removed += 1
            except OSError:
                continue
    except OSError:
        return removed
    return removed


def _maybe_sweep_stale_zip_files() -> None:
    global _LAST_ZIP_SWEEP_AT
    now = time.monotonic()
    with _ZIP_SWEEP_LOCK:
        if now - _LAST_ZIP_SWEEP_AT < 600.0:
            return
        _LAST_ZIP_SWEEP_AT = now
    cleanup_stale_zip_temp_files(max_age_seconds=3600)


class _TempZipFileResponse(StreamingResponse):
    """StreamingResponse subclass that streams a temporary ZIP via an async generator
    and guarantees idempotent fh.close() + os.unlink(tmp_path) on ALL exit paths:
    normal EOF, real TCP RST / ClientDisconnect, asyncio.CancelledError, I/O errors, or GC."""

    def __init__(
        self,
        path: str,
        *,
        media_type: str = "application/zip",
        headers: Optional[Dict[str, str]] = None,
        chunk_size: int = _ZIP_STREAM_CHUNK_BYTES,
    ) -> None:
        self._path = path
        self._chunk_size = chunk_size
        self._fh: Optional[Any] = None
        self._cleaned = False
        self._lock = threading.Lock()
        super().__init__(
            self._stream_chunks(),
            media_type=media_type,
            headers=headers,
        )

    def _cleanup(self) -> None:
        with self._lock:
            fh = self._fh
            self._fh = None
            already = self._cleaned
            self._cleaned = True
        if fh is not None:
            try:
                fh.close()
            except OSError:
                pass
        if not already:
            _safe_unlink(self._path)

    async def _stream_chunks(self):
        fh = None
        try:
            fh = await asyncio.to_thread(open, self._path, "rb")
            with self._lock:
                if self._cleaned:
                    return
                self._fh = fh
            while True:
                chunk = await asyncio.to_thread(fh.read, self._chunk_size)
                if not chunk:
                    break
                yield chunk
        finally:
            if fh is not None:
                with self._lock:
                    if self._fh is fh:
                        self._fh = None
                try:
                    fh.close()
                except OSError:
                    pass
            self._cleanup()

    async def __call__(self, scope, receive, send) -> None:
        try:
            await super().__call__(scope, receive, send)
        finally:
            with anyio.CancelScope(shield=True):
                with suppress(BaseException):
                    aclose = getattr(self.body_iterator, "aclose", None)
                    if callable(aclose):
                        await aclose()
            self._cleanup()

    def __del__(self) -> None:
        self._cleanup()


def _estimate_zip_archive_bytes(entries: List[tuple[SubmissionFile, Optional[Path], int]]) -> int:
    """Compute a conservative upper bound of the final ZIP archive byte size (including headers & Zip64 overhead)."""
    seen: set[str] = set()
    est = 98  # EOCD (22) + Zip64 EOCD (56) + Zip64 EOCD Locator (20)
    for idx, (f, _disk_path, sz) in enumerate(entries, start=1):
        arcname = _safe_zip_member_name(f.original_name, seen, idx)
        name_len = len(arcname.encode("utf-8"))
        # Local file header (30 + name) + Central directory entry (46 + name) + Zip64 extra headroom (48) + payload
        est += 76 + 2 * name_len + 48 + max(0, int(sz))
    return est


def _raise_missing_files_409(missing_files: List[Dict[str, str]]) -> None:
    cnt = len(missing_files)
    raise HTTPException(
        status_code=409,
        detail={
            "ok": False,
            "error": "MISSING_FILES",
            "missingCount": cnt,
            "missingFiles": missing_files,
            "message": f"有 {cnt} 份原文件在服务端缺失或不可读，无法打包完整压缩包。",
        },
        headers={
            "X-Daoan-Error": "MISSING_FILES",
            "X-Daoan-Missing-Count": str(cnt),
            "Cache-Control": "no-store",
        },
    )


def _prepare_submission_zip(
    submission_id: str,
    db: Session,
    storage: StorageBackend,
) -> tuple[Submission, List[tuple[SubmissionFile, Optional[Path], int]], int, Dict[str, str]]:
    """Shared strict validation for both HEAD and GET /api/submissions/{id}/files.zip."""
    sub = db.scalar(
        select(Submission)
        .options(joinedload(Submission.user), joinedload(Submission.files))
        .where(Submission.id == submission_id)
    )
    if not sub:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})

    bound_files = list(sub.files or [])
    if not bound_files:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "NO_FILES", "message": "该呈卷暂无可打包下载的有效附件。"},
            headers={"X-Daoan-Error": "NO_FILES", "Cache-Control": "no-store"},
        )

    resolved_entries: List[tuple[SubmissionFile, Optional[Path], int]] = []
    missing_files: List[Dict[str, str]] = []
    total_bytes = 0

    for f in bound_files:
        if isinstance(storage, LocalDiskStorage):
            try:
                disk_path = storage.resolve_path(f.storage_key)
                if not os.access(disk_path, os.R_OK):
                    raise PermissionError("Attachment not readable")
                sz = int(disk_path.stat().st_size)
            except (ValueError, FileNotFoundError, PermissionError, OSError):
                missing_files.append({"id": f.id, "filename": f.original_name})
                continue
            resolved_entries.append((f, disk_path, sz))
            total_bytes += max(0, sz)
        else:
            if not storage.exists(f.storage_key):
                missing_files.append({"id": f.id, "filename": f.original_name})
                continue
            sz = max(0, int(f.size_bytes or 0))
            resolved_entries.append((f, None, sz))
            total_bytes += sz

    if missing_files:
        _raise_missing_files_409(missing_files)

    if total_bytes > _ZIP_MAX_TOTAL_BYTES:
        limit_mb = _ZIP_MAX_TOTAL_BYTES // (1024 * 1024)
        raise HTTPException(
            status_code=413,
            detail={
                "ok": False,
                "error": "ZIP_TOO_LARGE",
                "totalBytes": total_bytes,
                "maxBytes": _ZIP_MAX_TOTAL_BYTES,
                "message": f"附件总大小超过单次打包上限（{limit_mb} MB），请逐个下载原文件。",
            },
            headers={"X-Daoan-Error": "ZIP_TOO_LARGE", "Cache-Control": "no-store"},
        )

    stu_name = (sub.user.name if sub.user and sub.user.name else (sub.user.account if sub.user else "学生")).strip()
    vol_char = "一二三四五六"[sub.chapter_id - 1] if 1 <= sub.chapter_id <= 6 else str(sub.chapter_id)
    zip_filename = f"{stu_name}_卷{vol_char}_附件合集.zip"
    estimated_bytes = _estimate_zip_archive_bytes(resolved_entries)
    headers = {
        "Content-Disposition": build_content_disposition(zip_filename, inline=False),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "X-Zip-File-Count": str(len(resolved_entries)),
        "X-Zip-Total-Bytes": str(total_bytes),
        "X-Zip-Estimated-Bytes": str(estimated_bytes),
    }
    return sub, resolved_entries, total_bytes, headers


@router.get("/{submission_id}/readable")
def get_readable_submission(
    submission_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return structured Chinese teaching sections strictly from the submission's frozen process_snapshot."""
    sub = db.scalar(
        select(Submission)
        .options(joinedload(Submission.user), joinedload(Submission.files))
        .where(Submission.id == submission_id)
    )
    if not sub:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})
    if user.role == "student" and sub.user_id != user.id:
        raise HTTPException(status_code=403, detail={"ok": False, "error": "FORBIDDEN", "message": "无权查看他人成果。"})

    audit_summary = summarize_platform_ai_audit(
        db,
        user_id=sub.user_id,
        chapter_id=sub.chapter_id,
        until_dt=sub.submitted_at,
    )
    readable = build_readable_submission(
        sub.chapter_id,
        sub.process_snapshot if isinstance(sub.process_snapshot, dict) else {},
        ai_audit_summary=audit_summary,
        file_count=len(sub.files or []),
    )
    return {
        "ok": True,
        "submissionId": sub.id,
        "chapterId": sub.chapter_id,
        "chapterTitle": sub.chapter_title or CHAPTER_TITLES.get(sub.chapter_id, f"卷{sub.chapter_id}"),
        "version": sub.version,
        "studentAccount": sub.user.account if sub.user else "",
        "studentName": sub.user.name if sub.user else "",
        "submittedAt": _iso_utc(sub.submitted_at),
        "viewedAt": _iso_utc(sub.viewed_at),
        "fileCount": len(sub.files or []),
        "summary": readable["summary"],
        "sections": readable["sections"],
    }


@router.head("/{submission_id}/files.zip")
def head_submission_files_zip(
    submission_id: str,
    _staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    """Lightweight preflight for ZIP download (same auth, missing-file 409, empty 400 & size checks; zero disk write)."""
    _sub, _entries, _total_bytes, headers = _prepare_submission_zip(submission_id, db, storage)
    return Response(status_code=200, media_type="application/zip", headers=headers)


@router.get("/{submission_id}/files.zip")
def download_submission_files_zip(
    submission_id: str,
    _staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    """Stream all bound submission attachments into a temp ZIP with strict integrity, resource budgets, and try/finally cleanup."""
    _maybe_sweep_stale_zip_files()
    _sub, resolved_entries, total_bytes, headers = _prepare_submission_zip(submission_id, db, storage)

    if not _ZIP_PACK_SEMAPHORE.acquire(blocking=False):
        raise HTTPException(
            status_code=503,
            detail={"ok": False, "error": "ZIP_BUSY", "message": "打包队列繁忙，请稍候重试。"},
            headers={"Retry-After": "3", "X-Daoan-Error": "ZIP_BUSY", "Cache-Control": "no-store"},
        )

    tmp_path = ""
    try:
        tmp_dir = tempfile.gettempdir()
        free_bytes = shutil.disk_usage(tmp_dir).free
        if free_bytes < total_bytes + _ZIP_DISK_RESERVE_BYTES:
            raise HTTPException(
                status_code=507,
                detail={
                    "ok": False,
                    "error": "INSUFFICIENT_STORAGE",
                    "message": "服务器临时空间不足，暂无法打包完整压缩包，请逐个下载原文件。",
                },
                headers={"X-Daoan-Error": "INSUFFICIENT_STORAGE", "Cache-Control": "no-store"},
            )

        tmp_fd, tmp_path = tempfile.mkstemp(prefix=_ZIP_TMP_PREFIX, suffix=_ZIP_TMP_SUFFIX, dir=tmp_dir)
        os.close(tmp_fd)
        try:
            seen_names: set[str] = set()
            with zipfile.ZipFile(tmp_path, mode="w", allowZip64=True) as zf:
                for idx, (f, disk_path, _sz) in enumerate(resolved_entries, start=1):
                    arcname = _safe_zip_member_name(f.original_name, seen_names, idx)
                    ext = Path(arcname).suffix.lower()
                    ctype = zipfile.ZIP_STORED if ext in _ZIP_STORED_EXTS else zipfile.ZIP_DEFLATED
                    try:
                        if isinstance(storage, LocalDiskStorage):
                            fresh_path = storage.resolve_path(f.storage_key)
                            zf.write(str(fresh_path), arcname=arcname, compress_type=ctype)
                        else:
                            info = zipfile.ZipInfo(arcname)
                            info.compress_type = ctype
                            with storage.open_file(f.storage_key) as src, zf.open(info, "w") as dst:
                                shutil.copyfileobj(src, dst, length=128 * 1024)
                    except (ValueError, FileNotFoundError, PermissionError, OSError):
                        _safe_unlink(tmp_path)
                        tmp_path = ""
                        _raise_missing_files_409([{"id": f.id, "filename": f.original_name}])
            zip_size = os.path.getsize(tmp_path)
        except BaseException:
            if tmp_path:
                _safe_unlink(tmp_path)
            raise
    finally:
        _ZIP_PACK_SEMAPHORE.release()

    headers["Content-Length"] = str(zip_size)
    try:
        return _TempZipFileResponse(
            tmp_path,
            media_type="application/zip",
            headers=headers,
            chunk_size=_ZIP_STREAM_CHUNK_BYTES,
        )
    except BaseException:
        _safe_unlink(tmp_path)
        raise
