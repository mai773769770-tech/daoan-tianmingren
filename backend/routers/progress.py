"""Six-chapter progress persistence, server-authoritative gate/meditation state machine, and Ch4 anti-cheat reading records."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.assessment_engine import score_gate_submission
from backend.deps import get_current_user, get_db, require_roles
from backend.models import ChapterProgress, ReadingRecord, User, utcnow

router = APIRouter(tags=["progress"])

CH4_STANDARD_CODE = "JTG-B05-2015"
CH4_MIN_SECONDS = 300  # 5 minutes
CH6_SOLEMN_MIN_SECONDS = 30.0  # strict server-enforced 30s solemn vigil
MAX_HEARTBEAT_STEP_SECONDS = 30  # hard upper bound per heartbeat
MAX_RECENT_HEARTBEAT_IDS = 100  # bounded multi-heartbeat dedup window

GATE_AUTHORITY_SOURCE = "server_gate_submit_v2"

_AUTHORITATIVE_MEDITATION_KEYS = {
    "meditation",
    "meditationActive",
    "noAiActive",
    "sitDone",
    "started",
    "sealed",
    "active",
    "ch6NoAiActive",
    "ch6NoAiMode",
    "ch6SolemnStartedAt",
    "ch6SolemnCompleted",
    "ch6SolemnCompletedAt",
    "ch6SolemnClientSeq",
}
_AUTHORITATIVE_SNAPSHOT_TOP_KEYS = {
    "gate",
    "gateData",
    "gatePassed",
    "gateScore",
    "gateLocked",
    "qualification",
    "qualPassed",
    "meditationActive",
    "noAiActive",
    "sitDone",
}


def is_authoritative_gate_record(prog: Optional[ChapterProgress]) -> bool:
    """Return True ONLY when ChapterProgress gate data was authoritatively graded by /gate-submit."""
    if prog is None:
        return False
    if prog.gate_authority_source != GATE_AUTHORITY_SOURCE or prog.gate_graded_at is None:
        return False
    gd = prog.gate_data
    if not isinstance(gd, dict) or not gd:
        return False
    if gd.get("serverVerified") is not True:
        return False
    if gd.get("gateAuthoritySource") != GATE_AUTHORITY_SOURCE:
        return False
    if not gd.get("gateGradedAt"):
        return False
    return True


def is_authoritative_sealed_gate(gate_obj: Any) -> bool:
    """Return True ONLY when a sealed submission gate/qualification dict carries v2 server authority markers."""
    if not isinstance(gate_obj, dict) or not gate_obj:
        return False
    return (
        gate_obj.get("serverVerified") is True
        and gate_obj.get("gateAuthoritySource") == GATE_AUTHORITY_SOURCE
        and bool(gate_obj.get("gateGradedAt"))
    )


class ProgressUpdateRequest(BaseModel):
    gate_data: Optional[Dict[str, Any]] = None
    meditation_data: Optional[Dict[str, Any]] = None
    snapshot: Optional[Dict[str, Any]] = None


class GateSubmitRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    answers: Dict[str, Any] = Field(default_factory=dict)
    bank_version: Optional[str] = Field(None, alias="bankVersion", max_length=64)


class MeditationActionRequest(BaseModel):
    notes: Optional[Dict[str, Any]] = None
    elapsed_seconds: Optional[int] = Field(None, ge=0, le=86400)


class Ch6SolemnStateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    action: str = Field(..., pattern="^(start|complete|enter_write|pause_write)$")
    client_seq: Optional[int] = Field(None, alias="clientSeq", ge=0)


class ReadingHeartbeatRequest(BaseModel):
    delta_seconds: int = Field(0, ge=0, le=3600)
    client_total_seconds: Optional[int] = Field(None, ge=0)
    heartbeat_id: Optional[str] = Field(None, max_length=64)
    standard_code: str = Field(CH4_STANDARD_CODE, max_length=64)


class ReadingConfirmRequest(BaseModel):
    standard_code: str = Field(CH4_STANDARD_CODE, max_length=64)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _iso_utc(dt: Optional[datetime]) -> Optional[str]:
    u = _as_utc(dt)
    return u.isoformat() if u is not None else None


def _epoch_ms_utc(dt: Optional[datetime]) -> Optional[int]:
    u = _as_utc(dt)
    return int(u.timestamp() * 1000) if u is not None else None


def _lock_user_row(db: Session, user_id: int) -> None:
    """Acquire consistent User row lock (users -> chapter_progress) before mutating progress/meditation_data JSON."""
    locked_uid = db.scalar(select(User.id).where(User.id == user_id).with_for_update())
    if locked_uid is None:
        db.rollback()
        raise HTTPException(status_code=401, detail={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效。"})


def _serialize_progress(row: ChapterProgress) -> Dict[str, Any]:
    authoritative_gate = is_authoritative_gate_record(row)
    med = row.meditation_data or {}
    return {
        "chapterId": row.chapter_id,
        "gatePassed": bool(row.gate_passed) if authoritative_gate else False,
        "gateScore": row.gate_score if authoritative_gate else None,
        "gateAuthoritySource": row.gate_authority_source if authoritative_gate else None,
        "gateGradedAt": _iso_utc(row.gate_graded_at) if authoritative_gate else None,
        "meditationActive": bool(row.meditation_active),
        "meditationStartedAt": _iso_utc(row.meditation_started_at),
        "meditationSealedAt": _iso_utc(row.meditation_sealed_at),
        "ch6NoAiActive": bool(med.get("ch6NoAiActive")) if row.chapter_id == 6 else False,
        "ch6NoAiMode": med.get("ch6NoAiMode") if row.chapter_id == 6 else None,
        "ch6SolemnCompleted": bool(med.get("ch6SolemnCompleted")) if row.chapter_id == 6 else False,
        "ch6SolemnStartedAt": med.get("ch6SolemnStartedAt") if row.chapter_id == 6 else None,
        "ch6SolemnCompletedAt": med.get("ch6SolemnCompletedAt") if row.chapter_id == 6 else None,
        "ch6SolemnClientSeq": int(med.get("ch6SolemnClientSeq") or 0) if row.chapter_id == 6 else 0,
        "gateData": (row.gate_data or {}) if authoritative_gate else {},
        "meditationData": med,
        "snapshot": row.snapshot or {},
        "updatedAt": _iso_utc(row.updated_at),
    }


def _serialize_reading(row: Optional[ReadingRecord], standard_code: str = CH4_STANDARD_CODE) -> Dict[str, Any]:
    if row is None:
        return {
            "chapterId": 4,
            "standardCode": standard_code,
            "pdfVersion": standard_code,
            "accumulatedSeconds": 0,
            "accumulatedMs": 0,
            "minSeconds": CH4_MIN_SECONDS,
            "completed": False,
            "startedAt": None,
            "lastHeartbeatAt": None,
            "confirmedAt": None,
            "updatedAt": None,
            "recorded": False,
            "serverVerified": False,
        }
    return {
        "chapterId": row.chapter_id,
        "standardCode": row.standard_code,
        "pdfVersion": row.standard_code,
        "accumulatedSeconds": int(row.accumulated_seconds or 0),
        "accumulatedMs": int(row.accumulated_seconds or 0) * 1000,
        "minSeconds": CH4_MIN_SECONDS,
        "completed": bool(row.completed),
        "startedAt": _iso_utc(row.started_at),
        "lastHeartbeatAt": _iso_utc(row.last_heartbeat_at),
        "confirmedAt": _iso_utc(row.confirmed_at),
        "updatedAt": _iso_utc(row.updated_at),
        "recorded": True,
        "serverVerified": True,
    }


def _resolve_target_user(db: Session, current_user: User, student_account: Optional[str]) -> User:
    if current_user.role == "student":
        if student_account and student_account.strip() != current_user.account:
            raise HTTPException(
                status_code=403,
                detail={"ok": False, "error": "FORBIDDEN", "message": "学生仅可查看本人学习进度。"},
            )
        return current_user
    if not student_account:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "MISSING_STUDENT", "message": "请指定 student_account。"},
        )
    target = db.scalar(select(User).where(User.account == student_account.strip(), User.role == "student"))
    if not target:
        raise HTTPException(
            status_code=404,
            detail={"ok": False, "error": "NOT_FOUND", "message": "未找到对应学生。"},
        )
    return target


def _get_or_create_progress(db: Session, user_id: int, chapter_id: int) -> ChapterProgress:
    row = db.scalar(
        select(ChapterProgress).where(ChapterProgress.user_id == user_id, ChapterProgress.chapter_id == chapter_id)
    )
    if row is not None:
        return row
    row = ChapterProgress(
        user_id=user_id,
        chapter_id=chapter_id,
        gate_passed=False,
        gate_score=None,
        meditation_active=False,
        gate_data={},
        meditation_data={},
        snapshot={},
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        row = db.scalar(
            select(ChapterProgress).where(ChapterProgress.user_id == user_id, ChapterProgress.chapter_id == chapter_id)
        )
        if row is None:
            raise
    return row


@router.get("/progress")
def list_progress(
    student_account: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = _resolve_target_user(db, user, student_account)
    rows = db.scalars(
        select(ChapterProgress).where(ChapterProgress.user_id == target.id).order_by(ChapterProgress.chapter_id.asc())
    ).all()
    reading = db.scalar(
        select(ReadingRecord).where(
            ReadingRecord.user_id == target.id,
            ReadingRecord.chapter_id == 4,
            ReadingRecord.standard_code == CH4_STANDARD_CODE,
        )
    )
    return {
        "ok": True,
        "studentAccount": target.account,
        "chapters": {str(r.chapter_id): _serialize_progress(r) for r in rows},
        "readingCh4": _serialize_reading(reading),
    }


@router.get("/progress/{chapter_id}")
def get_chapter_progress(
    chapter_id: int,
    student_account: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    target = _resolve_target_user(db, user, student_account)
    row = db.scalar(
        select(ChapterProgress).where(ChapterProgress.user_id == target.id, ChapterProgress.chapter_id == chapter_id)
    )
    return {
        "ok": True,
        "chapterId": chapter_id,
        "progress": _serialize_progress(row) if row else {
            "chapterId": chapter_id,
            "gatePassed": False,
            "gateScore": None,
            "meditationActive": False,
            "meditationStartedAt": None,
            "meditationSealedAt": None,
            "gateData": {},
            "meditationData": {},
            "snapshot": {},
            "updatedAt": None,
        },
    }


def _sanitize_client_snapshot(raw_snapshot: Dict[str, Any], _row: ChapterProgress) -> Dict[str, Any]:
    """Strip ALL client-supplied gate* and authoritative meditation fields from draft snapshots."""
    cleaned = {
        k: v
        for k, v in raw_snapshot.items()
        if k not in _AUTHORITATIVE_SNAPSHOT_TOP_KEYS and not str(k).lower().startswith("gate")
    }
    if isinstance(cleaned.get("meditation"), dict):
        m = {k: v for k, v in cleaned["meditation"].items() if k not in _AUTHORITATIVE_MEDITATION_KEYS}
        cleaned["meditation"] = m
    return cleaned


@router.put("/progress/{chapter_id}")
def upsert_chapter_progress(
    chapter_id: int,
    body: ProgressUpdateRequest,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Persist student draft snapshots.

    Strict server-authoritative state machine invariant:
    - Generic PUT COMPLETELY IGNORES `gate_data` and any top-level `gate*` fields (must go through /gate-submit).
    - Generic PUT NEVER sets, activates, or clears meditation fields (must go through /meditation/start & /meditation/complete).
    """
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})

    for attempt in range(2):
        try:
            _lock_user_row(db, user.id)
            row = _get_or_create_progress(db, user.id, chapter_id)
            db.refresh(row)
            # Intentionally ignore body.gate_data completely: gate state is strictly /gate-submit exclusive.
            if body.meditation_data is not None:
                # Strip ALL authoritative meditation flags; preserve only non-authoritative draft notes if any
                existing_med = dict(row.meditation_data or {})
                for k, v in body.meditation_data.items():
                    if k not in _AUTHORITATIVE_MEDITATION_KEYS and k not in ("sealedNotes", "startedAt", "sealedAt", "serverElapsedSeconds", "elapsedSeconds"):
                        existing_med[k] = v
                existing_med["noAiActive"] = bool(row.meditation_active)
                existing_med["started"] = _epoch_ms_utc(row.meditation_started_at)
                existing_med["sealed"] = _epoch_ms_utc(row.meditation_sealed_at)
                existing_med["startedAt"] = _iso_utc(row.meditation_started_at)
                existing_med["sealedAt"] = _iso_utc(row.meditation_sealed_at)
                row.meditation_data = existing_med
            if body.snapshot is not None:
                row.snapshot = _sanitize_client_snapshot(body.snapshot, row)
            row.updated_at = utcnow()
            db.commit()
            db.refresh(row)
            return {"ok": True, "progress": _serialize_progress(row)}
        except IntegrityError:
            db.rollback()
            if attempt == 1:
                raise HTTPException(status_code=409, detail={"ok": False, "error": "CONFLICT", "message": "进度保存并发冲突，请重试。"})

    raise HTTPException(status_code=409, detail={"ok": False, "error": "CONFLICT", "message": "进度保存失败，请重试。"})


@router.post("/progress/chapters/{chapter_id}/gate-submit")
@router.post("/progress/{chapter_id}/gate-submit")
def submit_chapter_gate(
    chapter_id: int,
    body: GateSubmitRequest,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Authoritative server-side grading for the 5-question qualification gate."""
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    cleaned_bank_ver = str(body.bank_version or "").strip()
    if not cleaned_bank_ver:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "GATE_VERSION_REQUIRED",
                "message": "提交门槛作答必须携带非空题库版本号 bankVersion，请刷新页面后重新提交。",
            },
        )
    try:
        graded = score_gate_submission(chapter_id, body.answers, bank_version=cleaned_bank_ver)
    except ValueError as exc:
        err_msg = str(exc)
        if "缺少门槛题库版本号" in err_msg:
            err_code = "GATE_VERSION_REQUIRED"
        elif "题库版本不一致" in err_msg:
            err_code = "GATE_VERSION_MISMATCH"
        else:
            err_code = "INVALID_GATE_ANSWERS"
        raise HTTPException(status_code=400, detail={"ok": False, "error": err_code, "message": err_msg})

    _lock_user_row(db, user.id)
    row = _get_or_create_progress(db, user.id, chapter_id)
    db.refresh(row)
    now = utcnow()
    now_iso = now.isoformat()
    # Never inherit legacy unverified client gate_data or legacy forged flags
    prev_authoritative = is_authoritative_gate_record(row)
    existing_gate = dict(row.gate_data or {}) if prev_authoritative else {}
    prev_passed = bool(row.gate_passed) if prev_authoritative else False

    if chapter_id in (2, 4, 6):
        attempts = list(existing_gate.get("attempts") or [])
        attempts.append(
            {
                "answers": graded["canonicalAnswers"],
                "score": graded["correctCount"],
                "submittedAt": now_iso,
            }
        )
        new_gate_data = {
            "version": graded["version"],
            "answers": graded["canonicalAnswers"],
            "lastSubmittedAnswers": graded["canonicalAnswers"],
            "attempts": attempts,
            "lastScore": graded["correctCount"],
            "wrongIndices": graded["wrongIndices"],
            "passed": bool(prev_passed or graded["passed"]),
            "serverVerified": True,
            "gateAuthoritySource": GATE_AUTHORITY_SOURCE,
            "gateGradedAt": now_iso,
        }
    else:
        prev_attempts = int(existing_gate.get("attempts") or 0)
        new_gate_data = {
            "questionVersion": graded["version"],
            "attempts": prev_attempts + 1,
            "attempted": True,
            "answers": graded["canonicalAnswers"],
            "lastSubmittedAnswers": graded["canonicalAnswers"],
            "lastScore": graded["correctCount"],
            "wrongIndices": graded["wrongIndices"],
            "passed": bool(prev_passed or graded["passed"]),
            "passedAt": existing_gate.get("passedAt") or (_epoch_ms_utc(now) if graded["passed"] else None),
            "bypassed": False,
            "serverVerified": True,
            "gateAuthoritySource": GATE_AUTHORITY_SOURCE,
            "gateGradedAt": now_iso,
        }

    row.gate_passed = bool(prev_passed or graded["passed"])
    # 按最近一次完整 5 题作答更新权威门槛分（每题 2 分，0/2/4/6/8/10），与 assessment_engine.gate_points 严格一致
    row.gate_score = int(graded["points"])
    row.gate_authority_source = GATE_AUTHORITY_SOURCE
    row.gate_graded_at = now
    row.gate_data = new_gate_data
    row.updated_at = now
    db.commit()
    db.refresh(row)

    return {
        "ok": True,
        "chapterId": chapter_id,
        "passed": bool(graded["passed"]),
        "gatePassed": bool(row.gate_passed),
        "correctCount": graded["correctCount"],
        "total": graded["total"],
        "points": graded["points"],
        "wrongIndices": graded["wrongIndices"],
        "version": graded["version"],
        "progress": _serialize_progress(row),
    }


@router.post("/progress/chapters/{chapter_id}/meditation/start")
@router.post("/progress/{chapter_id}/meditation/start")
def start_chapter_meditation(
    chapter_id: int,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Enter server-enforced meditation (No-AI lock) with atomic state transition."""
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    _lock_user_row(db, user.id)
    row = _get_or_create_progress(db, user.id, chapter_id)
    db.refresh(row)
    now = utcnow()
    if row.meditation_sealed_at is None:
        started_at = _as_utc(row.meditation_started_at) or now
        med = dict(row.meditation_data or {})
        med["noAiActive"] = True
        med["started"] = _epoch_ms_utc(started_at)
        med["startedAt"] = _iso_utc(started_at)
        med["sealed"] = None
        med["sealedAt"] = None
        db.execute(
            update(ChapterProgress)
            .where(
                ChapterProgress.id == row.id,
                ChapterProgress.meditation_sealed_at.is_(None),
            )
            .values(
                meditation_active=True,
                meditation_started_at=started_at,
                meditation_data=med,
                updated_at=now,
            )
        )
        db.commit()
        db.refresh(row)
    return {
        "ok": True,
        "meditationActive": bool(row.meditation_active),
        "alreadySealed": row.meditation_sealed_at is not None,
        "progress": _serialize_progress(row),
    }


@router.post("/progress/chapters/{chapter_id}/meditation/complete")
@router.post("/progress/{chapter_id}/meditation/complete")
def complete_chapter_meditation(
    chapter_id: int,
    body: Optional[MeditationActionRequest] = None,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Seal meditation on server and lift the No-AI lock.

    Strictly requires `meditation_active == True` (returns 409 otherwise) via atomic conditional UPDATE.
    """
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    _lock_user_row(db, user.id)
    row = _get_or_create_progress(db, user.id, chapter_id)
    db.refresh(row)
    if not row.meditation_active:
        already_sealed = row.meditation_sealed_at is not None
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "MEDITATION_NOT_ACTIVE",
                "alreadySealed": already_sealed,
                "message": (
                    "本卷打坐静思已在服务端完成封签，请刷新同步最新状态。"
                    if already_sealed
                    else "当前未处于服务端打坐静思状态，无法完成静思封签。"
                ),
                "progress": _serialize_progress(row),
            },
        )
    now = utcnow()
    started_at = _as_utc(row.meditation_started_at) or now
    server_elapsed = max(0, int((now - started_at).total_seconds()))
    med = dict(row.meditation_data or {})
    med["noAiActive"] = False
    med["started"] = _epoch_ms_utc(started_at)
    med["startedAt"] = _iso_utc(started_at)
    med["sealed"] = _epoch_ms_utc(now)
    med["sealedAt"] = _iso_utc(now)
    med["serverElapsedSeconds"] = server_elapsed
    # Authoritative elapsedSeconds strictly uses server clock (never client-claimed duration)
    med["elapsedSeconds"] = server_elapsed
    if body and body.notes is not None:
        med["notes"] = body.notes
        med["sealedNotes"] = dict(body.notes)

    res = db.execute(
        update(ChapterProgress)
        .where(
            ChapterProgress.id == row.id,
            ChapterProgress.meditation_active.is_(True),
        )
        .values(
            meditation_active=False,
            meditation_started_at=started_at,
            meditation_sealed_at=now,
            meditation_data=med,
            updated_at=now,
        )
    )
    if res.rowcount == 0:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "MEDITATION_NOT_ACTIVE",
                "message": "静思状态已变更，无法重复完成封签。",
            },
        )
    db.commit()
    db.refresh(row)
    return {"ok": True, "meditationActive": False, "progress": _serialize_progress(row)}


def _parse_iso_utc(raw: Optional[str]) -> Optional[datetime]:
    if not raw or not isinstance(raw, str):
        return None
    text = raw.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        return _as_utc(datetime.fromisoformat(text))
    except ValueError:
        return None


@router.post("/progress/chapters/6/solemn")
@router.post("/progress/6/solemn")
def update_ch6_solemn_lock(
    body: Ch6SolemnStateRequest,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Authoritative server-side AI seal state machine for Ch6 30s solemn vigil & independent life verdict.

    Serialized under the unified User row lock with monotonic clientSeq anti-reordering:
    - start: records server ch6SolemnStartedAt (never resets if already running) and locks AI (ch6_solemn)
    - complete: requires server wall-clock elapsed >= 30.0s since ch6SolemnStartedAt before setting
      ch6SolemnCompleted=True and transitioning AI seal to ch6_soul_write
    - enter_write: requires server ch6SolemnCompleted==True (NEVER sets it!), re-engages ch6_soul_write
    - pause_write: requires server ch6SolemnCompleted==True and not in ch6_solemn, releases AI seal for earlier steps
    """
    _lock_user_row(db, user.id)

    row = _get_or_create_progress(db, user.id, 6)
    db.refresh(row)
    med = dict(row.meditation_data or {})
    now = utcnow()
    now_iso = now.isoformat()
    action = body.action

    stored_seq = int(med.get("ch6SolemnClientSeq") or 0)
    if (stored_seq > 0 and (body.client_seq is None or body.client_seq <= stored_seq)) or (
        body.client_seq is not None and body.client_seq <= stored_seq
    ):
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "STALE_SOLEMN_TRANSITION",
                "message": "收到过期的铸安魂状态同步请求，已保留服务端最新封缄状态。",
                "currentClientSeq": stored_seq,
                "ch6NoAiActive": bool(med.get("ch6NoAiActive")),
                "ch6NoAiMode": med.get("ch6NoAiMode"),
            },
        )

    if action == "start":
        if not med.get("ch6SolemnCompleted"):
            if not med.get("ch6SolemnStartedAt"):
                med["ch6SolemnStartedAt"] = now_iso
            med["ch6SolemnCompleted"] = False
            med["ch6NoAiActive"] = True
            med["ch6NoAiMode"] = "ch6_solemn"
        else:
            med["ch6NoAiActive"] = True
            med["ch6NoAiMode"] = "ch6_soul_write"
    elif action == "complete":
        if med.get("ch6SolemnCompleted") is True:
            med["ch6NoAiActive"] = True
            med["ch6NoAiMode"] = "ch6_soul_write"
        else:
            started_dt = _parse_iso_utc(med.get("ch6SolemnStartedAt"))
            if started_dt is None:
                db.rollback()
                raise HTTPException(
                    status_code=409,
                    detail={
                        "ok": False,
                        "error": "SOLEMN_NOT_STARTED",
                        "message": "尚未启动服务端三十秒肃穆计时，无法标记完成。",
                    },
                )
            elapsed = (now - started_dt).total_seconds()
            if elapsed < CH6_SOLEMN_MIN_SECONDS:
                remaining_ms = max(1, int((CH6_SOLEMN_MIN_SECONDS - elapsed) * 1000))
                db.rollback()
                raise HTTPException(
                    status_code=409,
                    detail={
                        "ok": False,
                        "error": "SOLEMN_TOO_EARLY",
                        "message": f"三十秒肃穆尚未满时（服务端已静默 {max(0.0, elapsed):.1f} 秒，需满 30 秒）。",
                        "elapsedSeconds": round(max(0.0, elapsed), 2),
                        "remainingMs": remaining_ms,
                    },
                )
            med["ch6SolemnCompleted"] = True
            med["ch6SolemnCompletedAt"] = now_iso
            med["ch6NoAiActive"] = True
            med["ch6NoAiMode"] = "ch6_soul_write"
    elif action == "enter_write":
        if med.get("ch6SolemnCompleted") is not True:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "ok": False,
                    "error": "SOLEMN_NOT_COMPLETED",
                    "message": "尚未完成服务端确认的三十秒肃穆，不可直接进入独立结语态。",
                },
            )
        med["ch6NoAiActive"] = True
        med["ch6NoAiMode"] = "ch6_soul_write"
    elif action == "pause_write":
        if med.get("ch6SolemnCompleted") is not True or med.get("ch6NoAiMode") == "ch6_solemn":
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "ok": False,
                    "error": "SOLEMN_IN_PROGRESS",
                    "message": "三十秒肃穆尚在进行中，不可提前解除封缄。",
                },
            )
        med["ch6NoAiActive"] = False
        med["ch6NoAiMode"] = None

    if body.client_seq is not None:
        med["ch6SolemnClientSeq"] = int(body.client_seq)

    row.meditation_data = med
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return {
        "ok": True,
        "ch6NoAiActive": bool(med.get("ch6NoAiActive")),
        "ch6NoAiMode": med.get("ch6NoAiMode"),
        "ch6SolemnCompleted": bool(med.get("ch6SolemnCompleted")),
        "clientSeq": int(med.get("ch6SolemnClientSeq") or 0),
        "progress": _serialize_progress(row),
    }


@router.get("/reading/ch4")
def get_ch4_reading(
    student_account: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = _resolve_target_user(db, user, student_account)
    row = db.scalar(
        select(ReadingRecord).where(
            ReadingRecord.user_id == target.id,
            ReadingRecord.chapter_id == 4,
            ReadingRecord.standard_code == CH4_STANDARD_CODE,
        )
    )
    return {"ok": True, "reading": _serialize_reading(row)}


@router.post("/reading/ch4/heartbeat")
def ch4_reading_heartbeat(
    body: ReadingHeartbeatRequest,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Server-trusted monotonic accumulation for JTG B05-2015 reading time.

    Strict anti-cheat rules:
    - First heartbeat initializes server session anchor (`started_at = now`, `last_heartbeat_at = now`, +0s).
    - No additive +2s spam tolerance: increment <= min(client_delta, floor(now - last_heartbeat_at), 30s).
    - Session total ceiling: accumulated_seconds NEVER exceeds floor(now - started_at).
    - Multi-heartbeat deduplication: recent 100 heartbeat_ids are tracked and skipped idempotently.
    - Never trusts client_total_seconds to jump ahead; frozen once confirmed.
    """
    code = (body.standard_code or CH4_STANDARD_CODE).strip() or CH4_STANDARD_CODE
    row = db.scalar(
        select(ReadingRecord).where(
            ReadingRecord.user_id == user.id,
            ReadingRecord.chapter_id == 4,
            ReadingRecord.standard_code == code,
        )
    )
    now = utcnow()
    if row is None:
        row = ReadingRecord(
            user_id=user.id,
            chapter_id=4,
            standard_code=code,
            accumulated_seconds=0,
            completed=False,
            started_at=now,
            last_heartbeat_at=None,
            last_heartbeat_id=None,
            recent_heartbeat_ids=[],
        )
        db.add(row)

    if row.completed:
        return {"ok": True, "reading": _serialize_reading(row, code), "acceptedDelta": 0}

    recent_ids: List[str] = list(row.recent_heartbeat_ids or [])
    if row.last_heartbeat_id and row.last_heartbeat_id not in recent_ids:
        recent_ids.append(row.last_heartbeat_id)

    hb_id = (body.heartbeat_id or "").strip() or None
    if hb_id and (hb_id == row.last_heartbeat_id or hb_id in recent_ids):
        return {"ok": True, "reading": _serialize_reading(row, code), "acceptedDelta": 0, "deduplicated": True}

    if row.started_at is None:
        row.started_at = now

    started_at = _as_utc(row.started_at) or now
    prev_hb = _as_utc(row.last_heartbeat_at)
    cur_accum = int(row.accumulated_seconds or 0)

    if prev_hb is None:
        # First heartbeat anchors the reading session start; cannot credit prior unverified time
        safe_delta = 0
        row.last_heartbeat_at = now
    else:
        server_elapsed = max(0.0, (now - prev_hb).total_seconds())
        session_elapsed = max(0.0, (now - started_at).total_seconds())
        remaining_session_budget = max(0, int(session_elapsed) - cur_accum)
        step_cap = min(max(0, int(body.delta_seconds)), int(server_elapsed), MAX_HEARTBEAT_STEP_SECONDS)
        safe_delta = min(step_cap, remaining_session_budget)
        if safe_delta > 0:
            if server_elapsed < MAX_HEARTBEAT_STEP_SECONDS and int(body.delta_seconds) >= int(server_elapsed):
                # Preserve sub-second remainder without exceeding real wallclock
                candidate_ts = prev_hb + timedelta(seconds=safe_delta)
                row.last_heartbeat_at = candidate_ts if candidate_ts <= now else now
            else:
                row.last_heartbeat_at = now
        elif server_elapsed >= MAX_HEARTBEAT_STEP_SECONDS or int(body.delta_seconds) == 0:
            row.last_heartbeat_at = now

    row.accumulated_seconds = cur_accum + safe_delta
    if hb_id:
        row.last_heartbeat_id = hb_id
        recent_ids.append(hb_id)
        if len(recent_ids) > MAX_RECENT_HEARTBEAT_IDS:
            recent_ids = recent_ids[-MAX_RECENT_HEARTBEAT_IDS:]
        row.recent_heartbeat_ids = recent_ids
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return {"ok": True, "reading": _serialize_reading(row, code), "acceptedDelta": safe_delta}


@router.post("/reading/ch4/confirm")
def ch4_reading_confirm(
    body: Optional[ReadingConfirmRequest] = None,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    code = ((body.standard_code if body else CH4_STANDARD_CODE) or CH4_STANDARD_CODE).strip()
    row = db.scalar(
        select(ReadingRecord).where(
            ReadingRecord.user_id == user.id,
            ReadingRecord.chapter_id == 4,
            ReadingRecord.standard_code == code,
        )
    )
    if row is None or int(row.accumulated_seconds or 0) < CH4_MIN_SECONDS:
        current = int(row.accumulated_seconds or 0) if row else 0
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "INSUFFICIENT_READING_TIME",
                "message": f"服务端有效阅读时长不足 5 分钟（当前已累计 {current} 秒），请继续阅读后再确认。",
                "accumulatedSeconds": current,
                "minSeconds": CH4_MIN_SECONDS,
            },
        )
    if not row.completed:
        now = utcnow()
        row.completed = True
        row.confirmed_at = now
        row.updated_at = now
        db.commit()
        db.refresh(row)
    return {"ok": True, "reading": _serialize_reading(row, code)}
