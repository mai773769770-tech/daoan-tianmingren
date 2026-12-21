"""Formal versioned chapter submission endpoints (Chapters 1-6, no class isolation)."""
from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.deps import get_current_user, get_db, require_roles
from backend.models import ChapterProgress, ReadingRecord, Submission, SubmissionFile, User, utcnow
from backend.routers.files import _detect_api_prefix, serialize_file
from backend.routers.progress import CH4_STANDARD_CODE, _serialize_reading

router = APIRouter(prefix="/submissions", tags=["submissions"])

CHAPTER_TITLES = {
    1: "卷一 · 五洲观澜",
    2: "卷二 · 守望归途",
    3: "卷三 · 智行合一",
    4: "卷四 · 把脉通衢",
    5: "卷五 · 鉴往知来",
    6: "卷六 · 审患护安",
}


class CreateSubmissionRequest(BaseModel):
    chapter_id: int = Field(..., ge=1, le=6)
    chapter_title: Optional[str] = Field(None, max_length=120)
    submission_kind: str = Field("chapter-work", max_length=40)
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
        "submittedAt": sub.submitted_at.isoformat() if sub.submitted_at else None,
        "viewedAt": sub.viewed_at.isoformat() if sub.viewed_at else None,
    }


@router.post("")
def create_submission(
    body: CreateSubmissionRequest,
    request: Request,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    dedup_file_ids = list(dict.fromkeys([fid.strip() for fid in body.file_ids if str(fid or "").strip()]))
    chapter_title = (body.chapter_title or CHAPTER_TITLES.get(body.chapter_id, "")).strip()[:120]

    for attempt in range(3):
        try:
            max_ver = db.scalar(
                select(func.max(Submission.version)).where(
                    Submission.user_id == user.id,
                    Submission.chapter_id == body.chapter_id,
                )
            )
            next_ver = int(max_ver or 0) + 1

            process_data = dict(body.process_snapshot or {})

            # Always seal authoritative server-side Ch4 JTG B05-2015 reading record (never trust client snapshot)
            if body.chapter_id == 4:
                reading = db.scalar(
                    select(ReadingRecord).where(
                        ReadingRecord.user_id == user.id,
                        ReadingRecord.chapter_id == 4,
                        ReadingRecord.standard_code == CH4_STANDARD_CODE,
                    )
                )
                process_data["readStandard"] = _serialize_reading(reading)

            # Enrich with server-verified gate_data if present in ChapterProgress
            prog = db.scalar(
                select(ChapterProgress).where(
                    ChapterProgress.user_id == user.id,
                    ChapterProgress.chapter_id == body.chapter_id,
                )
            )
            if prog and prog.gate_data and prog.gate_data.get("serverVerified"):
                if body.chapter_id in (2, 4, 6) and not process_data.get("qualification"):
                    process_data["qualification"] = prog.gate_data
                elif body.chapter_id in (1, 3, 5) and not process_data.get("gate"):
                    process_data["gate"] = prog.gate_data

            files_to_bind: List[SubmissionFile] = []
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
                process_snapshot=process_data,
                submitted_at=utcnow(),
            )
            db.add(sub)
            db.flush()

            for f in files_to_bind:
                f.submission_id = sub.id

            db.commit()
            loaded = db.scalar(
                select(Submission)
                .options(joinedload(Submission.user), joinedload(Submission.files))
                .where(Submission.id == sub.id)
            )
            prefix = _detect_api_prefix(request)
            return {"ok": True, "submission": serialize_submission(loaded, prefix)}
        except IntegrityError:
            db.rollback()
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
        .order_by(Submission.submitted_at.desc())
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
    sub = db.get(Submission, submission_id)
    if not sub:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})
    if sub.viewed_at is None:
        sub.viewed_at = utcnow()
        sub.viewed_by = staff.id
        db.commit()
        db.refresh(sub)
    return {"ok": True, "viewedAt": sub.viewed_at.isoformat() if sub.viewed_at else None}
