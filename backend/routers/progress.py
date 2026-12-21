"""Six-chapter progress persistence & Chapter 4 JTG B05-2015 monotonic reading records."""
from __future__ import annotations

from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.deps import get_current_user, get_db, require_roles
from backend.models import ChapterProgress, ReadingRecord, User, utcnow

router = APIRouter(tags=["progress"])

CH4_STANDARD_CODE = "JTG-B05-2015"
CH4_MIN_SECONDS = 300  # 5 minutes
MAX_HEARTBEAT_DELTA_SECONDS = 120  # cap single delta to prevent trivial client spoofing


class ProgressUpdateRequest(BaseModel):
    gate_data: Optional[Dict[str, Any]] = None
    meditation_data: Optional[Dict[str, Any]] = None
    snapshot: Optional[Dict[str, Any]] = None


class ReadingHeartbeatRequest(BaseModel):
    delta_seconds: int = Field(0, ge=0, le=3600)
    client_total_seconds: Optional[int] = Field(None, ge=0)
    standard_code: str = Field(CH4_STANDARD_CODE, max_length=64)


class ReadingConfirmRequest(BaseModel):
    standard_code: str = Field(CH4_STANDARD_CODE, max_length=64)


def _serialize_progress(row: ChapterProgress) -> Dict[str, Any]:
    return {
        "chapterId": row.chapter_id,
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
            "confirmedAt": None,
            "updatedAt": None,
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
        "confirmedAt": row.confirmed_at.isoformat() if row.confirmed_at else None,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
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
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    row = db.scalar(
        select(ChapterProgress).where(ChapterProgress.user_id == user.id, ChapterProgress.chapter_id == chapter_id)
    )
    if row is None:
        row = ChapterProgress(
            user_id=user.id,
            chapter_id=chapter_id,
            gate_data=body.gate_data or {},
            meditation_data=body.meditation_data or {},
            snapshot=body.snapshot or {},
        )
        db.add(row)
    else:
        if body.gate_data is not None:
            row.gate_data = body.gate_data
        if body.meditation_data is not None:
            row.meditation_data = body.meditation_data
        if body.snapshot is not None:
            row.snapshot = body.snapshot
        row.updated_at = utcnow()
    db.commit()
    db.refresh(row)
    return {"ok": True, "progress": _serialize_progress(row)}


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
    """Monotonically accumulate valid reading seconds for JTG B05-2015 (never rolls back)."""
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
        )
        db.add(row)

    if row.started_at is None:
        row.started_at = now

    # Monotonic non-decreasing accumulation: cap per-request increment to MAX_HEARTBEAT_DELTA_SECONDS
    safe_delta = min(max(0, int(body.delta_seconds)), MAX_HEARTBEAT_DELTA_SECONDS)
    next_total = int(row.accumulated_seconds or 0) + safe_delta
    # If client reports a higher total within cap (e.g. catching up after brief offline), never roll back
    if body.client_total_seconds is not None:
        capped_target = min(int(body.client_total_seconds), int(row.accumulated_seconds or 0) + MAX_HEARTBEAT_DELTA_SECONDS)
        next_total = max(next_total, capped_target)
    row.accumulated_seconds = max(int(row.accumulated_seconds or 0), next_total)
    row.updated_at = now
    db.commit()
    db.refresh(row)
    return {"ok": True, "reading": _serialize_reading(row, code)}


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
                "message": f"有效阅读时长不足 5 分钟（当前已累计 {current} 秒），请继续阅读后再确认。",
                "accumulatedSeconds": current,
                "minSeconds": CH4_MIN_SECONDS,
            },
        )
    if not row.completed:
        row.completed = True
        row.confirmed_at = utcnow()
        row.updated_at = utcnow()
        db.commit()
        db.refresh(row)
    return {"ok": True, "reading": _serialize_reading(row, code)}
