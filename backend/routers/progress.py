"""Six-chapter progress persistence, server-authoritative gate/meditation state machine, and Ch4 anti-cheat reading records."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.assessment_engine import score_gate_submission
from backend.deps import get_current_user, get_db, require_roles
from backend.models import ChapterProgress, ReadingRecord, User, utcnow

router = APIRouter(tags=["progress"])

CH4_STANDARD_CODE = "JTG-B05-2015"
CH4_MIN_SECONDS = 300  # 5 minutes
MAX_HEARTBEAT_STEP_SECONDS = 30  # hard upper bound per heartbeat
HEARTBEAT_TOLERANCE_SECONDS = 2  # clock jitter tolerance


class ProgressUpdateRequest(BaseModel):
    gate_data: Optional[Dict[str, Any]] = None
    meditation_data: Optional[Dict[str, Any]] = None
    snapshot: Optional[Dict[str, Any]] = None


class GateSubmitRequest(BaseModel):
    answers: Dict[str, Any] = Field(default_factory=dict)


class MeditationActionRequest(BaseModel):
    notes: Optional[Dict[str, Any]] = None
    elapsed_seconds: Optional[int] = Field(None, ge=0, le=86400)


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


def _serialize_progress(row: ChapterProgress) -> Dict[str, Any]:
    return {
        "chapterId": row.chapter_id,
        "gatePassed": bool(row.gate_passed),
        "gateScore": row.gate_score,
        "meditationActive": bool(row.meditation_active),
        "meditationStartedAt": row.meditation_started_at.isoformat() if row.meditation_started_at else None,
        "meditationSealedAt": row.meditation_sealed_at.isoformat() if row.meditation_sealed_at else None,
        "gateData": row.gate_data or {},
        "meditationData": row.meditation_data or {},
        "snapshot": row.snapshot or {},
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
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
            "serverVerified": True,
        }
    return {
        "chapterId": row.chapter_id,
        "standardCode": row.standard_code,
        "pdfVersion": row.standard_code,
        "accumulatedSeconds": int(row.accumulated_seconds or 0),
        "accumulatedMs": int(row.accumulated_seconds or 0) * 1000,
        "minSeconds": CH4_MIN_SECONDS,
        "completed": bool(row.completed),
        "startedAt": row.started_at.isoformat() if row.started_at else None,
        "lastHeartbeatAt": row.last_heartbeat_at.isoformat() if row.last_heartbeat_at else None,
        "confirmedAt": row.confirmed_at.isoformat() if row.confirmed_at else None,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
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


@router.put("/progress/{chapter_id}")
def upsert_chapter_progress(
    chapter_id: int,
    body: ProgressUpdateRequest,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Persist student draft snapshots.

    Security invariant (P0-2):
    - Generic PUT NEVER sets server-authoritative `gate_passed = True` (must go through /gate-submit).
    - Generic PUT NEVER clears server-authoritative `meditation_active` (must go through /meditation/complete).
    """
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})

    for attempt in range(2):
        try:
            row = _get_or_create_progress(db, user.id, chapter_id)
            if body.gate_data is not None:
                # Preserve server-authoritative pass status inside gate_data so client cannot spoof passed=True
                sanitized_gate = dict(body.gate_data)
                if not row.gate_passed:
                    sanitized_gate["passed"] = False
                row.gate_data = sanitized_gate
            if body.meditation_data is not None:
                incoming_med = dict(body.meditation_data)
                # Generic PUT may tighten lock (start meditation), NEVER loosen an active server lock
                if incoming_med.get("noAiActive") is True or (incoming_med.get("started") and not incoming_med.get("sealed")):
                    if not row.meditation_active:
                        row.meditation_active = True
                        row.meditation_started_at = row.meditation_started_at or utcnow()
                if row.meditation_active:
                    incoming_med["noAiActive"] = True
                    incoming_med["sealed"] = None
                row.meditation_data = incoming_med
            if body.snapshot is not None:
                row.snapshot = body.snapshot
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
    try:
        graded = score_gate_submission(chapter_id, body.answers)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_GATE_ANSWERS", "message": str(exc)})

    row = _get_or_create_progress(db, user.id, chapter_id)
    now = utcnow()
    existing_gate = dict(row.gate_data or {})

    if chapter_id in (2, 4, 6):
        attempts = list(existing_gate.get("attempts") or [])
        attempts.append(
            {
                "answers": graded["canonicalAnswers"],
                "score": graded["correctCount"],
                "submittedAt": now.isoformat(),
            }
        )
        new_gate_data = {
            **existing_gate,
            "version": graded["version"],
            "answers": graded["canonicalAnswers"],
            "attempts": attempts,
            "passed": bool(row.gate_passed or graded["passed"]),
            "serverVerified": True,
        }
    else:
        prev_attempts = int(existing_gate.get("attempts") or 0)
        new_gate_data = {
            **existing_gate,
            "questionVersion": graded["version"],
            "attempts": prev_attempts + 1,
            "attempted": True,
            "answers": graded["canonicalAnswers"],
            "lastSubmittedAnswers": graded["canonicalAnswers"],
            "lastScore": graded["correctCount"],
            "wrongIndices": graded["wrongIndices"],
            "passed": bool(row.gate_passed or graded["passed"]),
            "passedAt": existing_gate.get("passedAt") or (int(now.timestamp() * 1000) if graded["passed"] else None),
            "bypassed": False if (row.gate_passed or graded["passed"]) else bool(existing_gate.get("bypassed")),
            "serverVerified": True,
        }

    if graded["passed"]:
        row.gate_passed = True
    row.gate_score = max(int(row.gate_score or 0), int(graded["points"])) if row.gate_score is not None else int(graded["points"])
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
    """Enter server-enforced meditation (No-AI lock)."""
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    row = _get_or_create_progress(db, user.id, chapter_id)
    now = utcnow()
    if row.meditation_sealed_at is None:
        row.meditation_active = True
        if row.meditation_started_at is None:
            row.meditation_started_at = now
        med = dict(row.meditation_data or {})
        med["noAiActive"] = True
        med["started"] = med.get("started") or int(now.timestamp() * 1000)
        med["sealed"] = None
        row.meditation_data = med
        row.updated_at = now
        db.commit()
        db.refresh(row)
    return {"ok": True, "meditationActive": bool(row.meditation_active), "progress": _serialize_progress(row)}


@router.post("/progress/chapters/{chapter_id}/meditation/complete")
@router.post("/progress/{chapter_id}/meditation/complete")
def complete_chapter_meditation(
    chapter_id: int,
    body: Optional[MeditationActionRequest] = None,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    """Seal meditation on server and lift the No-AI lock."""
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    row = _get_or_create_progress(db, user.id, chapter_id)
    now = utcnow()
    if row.meditation_started_at is None:
        row.meditation_started_at = now
    row.meditation_active = False
    row.meditation_sealed_at = row.meditation_sealed_at or now
    med = dict(row.meditation_data or {})
    med["noAiActive"] = False
    med["started"] = med.get("started") or int(row.meditation_started_at.timestamp() * 1000)
    med["sealed"] = med.get("sealed") or int(row.meditation_sealed_at.timestamp() * 1000)
    if body and body.notes is not None:
        med["notes"] = body.notes
    if body and body.elapsed_seconds is not None:
        med["elapsedSeconds"] = int(body.elapsed_seconds)
    row.meditation_data = med
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return {"ok": True, "meditationActive": False, "progress": _serialize_progress(row)}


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

    Anti-cheat rule (P0-8):
    - Increment = min(client_delta, real_server_elapsed + 2s tolerance, 30s)
    - First heartbeat initializes server anchor (elapsed = 0 -> max +2s)
    - Duplicate heartbeat_id is ignored idempotently
    - Never trusts client_total_seconds to jump ahead
    - Frozen once confirmed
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
        )
        db.add(row)

    if row.completed:
        return {"ok": True, "reading": _serialize_reading(row, code), "acceptedDelta": 0}

    hb_id = (body.heartbeat_id or "").strip() or None
    if hb_id and row.last_heartbeat_id == hb_id:
        return {"ok": True, "reading": _serialize_reading(row, code), "acceptedDelta": 0, "deduplicated": True}

    if row.started_at is None:
        row.started_at = now

    prev_hb = _as_utc(row.last_heartbeat_at)
    if prev_hb is None:
        server_elapsed = 0.0
    else:
        server_elapsed = max(0.0, (now - prev_hb).total_seconds())

    max_allowed_by_wallclock = int(server_elapsed) + HEARTBEAT_TOLERANCE_SECONDS
    safe_delta = min(max(0, int(body.delta_seconds)), max_allowed_by_wallclock, MAX_HEARTBEAT_STEP_SECONDS)

    row.accumulated_seconds = int(row.accumulated_seconds or 0) + safe_delta
    row.last_heartbeat_at = now
    if hb_id:
        row.last_heartbeat_id = hb_id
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
