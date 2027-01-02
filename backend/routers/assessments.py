"""Four-actor assessment endpoints & server-computed portrait/overview endpoints.

Strict RBAC (no class filtering):
- self seat: ONLY student owner; once status='submitted', permanently locked
- teacher seat: ONLY teacher role; preserves history on revision; never overwrites other seats
- industry seat: ONLY industry role; preserves history on revision; never overwrites other seats
- ai seat: written exclusively via /api/ai/evaluate
"""
from __future__ import annotations

import csv
import io
import math
import unicodedata
from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.assessment_engine import (
    ROLES,
    chapter_result,
    compute_profile,
    has_required_evidence,
    load_rubric_schema,
    round1,
    validate_review,
)
from backend.deps import get_current_user, get_db, require_roles
from backend.evidence_builder import format_beijing_time, iso_utc
from backend.models import Assessment, Submission, SubmissionFile, User, utcnow
from backend.routers.files import build_content_disposition

router = APIRouter(tags=["assessments"])


class SeatItemEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    score: Optional[Union[int, float]] = None
    evidence: str = Field("", max_length=2000)

    @field_validator("score", mode="before")
    @classmethod
    def _validate_strict_score(cls, v: Any) -> Optional[Union[int, float]]:
        if v is None:
            return None
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            raise ValueError("分值必须为有效数值，不能为布尔或字符串")
        if isinstance(v, int):
            return v
        if not math.isfinite(v):
            raise ValueError("分值必须为有限数值")
        return v


class SeatReviewPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: Optional[str] = Field(None, max_length=64)
    status: str = Field("draft", pattern="^(draft|submitted)$")
    items: Dict[str, SeatItemEntry] = Field(default_factory=dict)
    reflection: str = Field("", max_length=10000)
    expectedUpdatedAt: Optional[str] = Field(None, max_length=64)


def _seat_to_review_dict(row: Assessment) -> Dict[str, Any]:
    updated_iso = iso_utc(row.updated_at or row.created_at)
    raw_items = row.items if isinstance(row.items, dict) else {}
    if row.seat == "ai":
        safe_items: Dict[str, Any] = {}
        for k, v in raw_items.items():
            if isinstance(v, dict) and has_required_evidence("ai", v):
                safe_items[k] = v
            else:
                safe_items[k] = {"score": None, "evidence": ""}
        items_out = safe_items
    else:
        items_out = raw_items
    return {
        "version": row.rubric_version,
        "status": row.status,
        "items": items_out,
        "reflection": row.reflection or "",
        "account": row.evaluator_account or ("deepseek" if row.seat == "ai" else ""),
        "evaluatorName": row.evaluator_name or ("DeepSeek" if row.seat == "ai" else ""),
        "model": row.ai_model,
        "supplement": row.supplement_text or "",
        "at": iso_utc(row.submitted_at or row.updated_at or row.created_at),
        "updatedAt": updated_iso,
    }


def build_submission_assessment_record(
    sub: Submission,
    seat_rows: List[Assessment],
    rubric_version: Optional[str] = None,
) -> Dict[str, Any]:
    schema = load_rubric_schema()
    ver = rubric_version or schema["version"]
    reviews: Dict[str, Any] = {}
    history: List[Dict[str, Any]] = []
    for row in seat_rows:
        if row.rubric_version != ver:
            continue
        rev_dict = _seat_to_review_dict(row)
        # Never show stale "正在排队等待" text on null subjective items when submission AI status already failed/disabled/unconfigured
        if (
            row.seat == "ai"
            and sub.ai_eval_status in ("failed", "disabled", "unconfigured")
            and isinstance(rev_dict.get("items"), dict)
        ):
            fallback_ev = (
                sub.ai_eval_message
                or "本次 AI 自动评阅未完成，请由教师点击「一键重新执行 AI 循证评价」补全；服务端核验项已独立保留。"
            )
            cleaned_items = {}
            for k, v in rev_dict["items"].items():
                if (
                    isinstance(v, dict)
                    and v.get("score") is None
                    and "正在排队等待" in str(v.get("evidence") or "")
                ):
                    cleaned_items[k] = {**v, "evidence": fallback_ev}
                else:
                    cleaned_items[k] = v
            rev_dict["items"] = cleaned_items
        reviews[row.seat] = rev_dict
        for h in (row.history or []):
            history.append({"role": row.seat, **h})
    history.sort(key=lambda x: str(x.get("at") or ""), reverse=True)

    rec = {
        "submissionId": sub.id,
        "submissionVersion": sub.version,
        "studentAccount": sub.user.account if sub.user else "",
        "studentId": f"stu_{sub.user.account}" if sub.user else "",
        "studentName": sub.user.name if sub.user else "",
        "chapterId": sub.chapter_id,
        "chapterTitle": sub.chapter_title,
        "submittedAt": iso_utc(sub.submitted_at),
        "aiEvalStatus": sub.ai_eval_status,
        "aiEvalMessage": sub.ai_eval_message,
        "version": ver,
        "reviews": reviews,
        "history": history,
    }
    rec["computed"] = chapter_result(sub.chapter_id, rec)
    return rec


def _compute_student_profile_from_db(db: Session, student: User) -> Dict[str, Any]:
    schema = load_rubric_schema()
    subs = db.scalars(
        select(Submission)
        .options(joinedload(Submission.user))
        .where(Submission.user_id == student.id)
        .order_by(Submission.submitted_at.desc(), Submission.version.desc(), Submission.id.desc())
    ).unique().all()

    latest_by_chapter: Dict[int, Submission] = {}
    for s in subs:
        if s.chapter_id not in latest_by_chapter:
            latest_by_chapter[s.chapter_id] = s

    sub_ids = [s.id for s in latest_by_chapter.values()]
    assess_by_sub: Dict[str, List[Assessment]] = {}
    if sub_ids:
        assess_rows = db.scalars(
            select(Assessment).where(
                Assessment.submission_id.in_(sub_ids),
                Assessment.rubric_version == schema["version"],
            )
        ).all()
        for a in assess_rows:
            assess_by_sub.setdefault(a.submission_id, []).append(a)

    records = [
        build_submission_assessment_record(s, assess_by_sub.get(s.id, []), schema["version"])
        for s in latest_by_chapter.values()
    ]
    prof = compute_profile(records)
    return {
        "student": {
            "account": student.account,
            "studentId": f"stu_{student.account}",
            "name": student.name,
        },
        "submittedChapters": sorted(latest_by_chapter.keys()),
        "profile": prof,
        "records": records,
    }


@router.get("/assessments/rubric")
def get_rubric():
    return {"ok": True, "rubric": load_rubric_schema()}


_CSV_FORMULA_TRIGGER_CHARS = frozenset({
    "=", "+", "-", "@", "\t", "\r", "\n",
    "＝", "＋", "－", "＠",
})


def _csv_safe_text_cell(value: Any) -> str:
    """Prevent CSV / Excel formula injection on text cells:
    - Normalizes embedded line breaks (\\r\\n, \\r, \\n) to spaces so rows cannot be split into formula rows
    - Skips all Unicode whitespace and Cc/Cf invisible control/format characters to find first visible char
    - Prefixes with a single quote when original text starts with TAB/CR/LF or first visible char is in ASCII/fullwidth formula trigger set
    """
    if value is None:
        return ""
    raw = str(value)
    if not raw:
        return ""
    starts_with_ctrl = raw[0] in ("\t", "\r", "\n")
    normalized = raw.replace("\r\n", " ").replace("\r", " ").replace("\n", " ")
    first_visible = None
    for ch in normalized:
        if ch.isspace() or unicodedata.category(ch) in ("Cc", "Cf"):
            continue
        first_visible = ch
        break
    if starts_with_ctrl or (first_visible is not None and first_visible in _CSV_FORMULA_TRIGGER_CHARS):
        return "'" + normalized
    return normalized


def _csv_export_headers(target_chapter: Optional[int]) -> Dict[str, str]:
    vol_chars = "一二三四五六"
    fname = (
        f"道安书院_卷{vol_chars[target_chapter - 1]}成绩与呈卷汇总.csv"
        if target_chapter is not None
        else "道安书院_全班成绩与呈卷汇总.csv"
    )
    return {
        "Content-Disposition": build_content_disposition(fname, inline=False),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
    }


@router.head("/assessments/export.csv")
def head_export_assessments_csv(
    chapterId: Optional[int] = Query(None, ge=1, le=6),
    chapter_id: Optional[int] = Query(None, ge=1, le=6),
    _staff: User = Depends(require_roles("teacher", "industry")),
):
    """Lightweight preflight for native browser CSV export."""
    target_chapter = chapterId if chapterId is not None else chapter_id
    return Response(
        status_code=200,
        media_type="text/csv; charset=utf-8",
        headers=_csv_export_headers(target_chapter),
    )


@router.get("/assessments/export.csv")
def export_assessments_csv(
    chapterId: Optional[int] = Query(None, ge=1, le=6),
    chapter_id: Optional[int] = Query(None, ge=1, le=6),
    _staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
):
    """Export class-wide submissions and four-actor scores as UTF-8 BOM CSV with formula-injection protection."""
    target_chapter = chapterId if chapterId is not None else chapter_id
    schema = load_rubric_schema()
    chapters_list = [c for c in schema["chapters"] if target_chapter is None or int(c["id"]) == int(target_chapter)]

    students = list(
        db.scalars(select(User).where(User.role == "student").order_by(User.account.asc())).all()
    )
    subs_stmt = (
        select(Submission)
        .options(joinedload(Submission.user))
        .order_by(Submission.submitted_at.desc(), Submission.version.desc(), Submission.id.desc())
    )
    if target_chapter is not None:
        subs_stmt = subs_stmt.where(Submission.chapter_id == target_chapter)
    all_subs = list(db.scalars(subs_stmt).unique().all())

    latest_sub_map: Dict[tuple[int, int], Submission] = {}
    for s in all_subs:
        key = (int(s.user_id), int(s.chapter_id))
        if key not in latest_sub_map:
            latest_sub_map[key] = s

    sub_ids = [s.id for s in latest_sub_map.values()]
    file_counts: Dict[str, int] = {}
    assess_by_sub: Dict[str, List[Assessment]] = {}
    if sub_ids:
        fc_rows = db.execute(
            select(SubmissionFile.submission_id, func.count(SubmissionFile.id))
            .where(SubmissionFile.submission_id.in_(sub_ids))
            .group_by(SubmissionFile.submission_id)
        ).all()
        for sid, cnt in fc_rows:
            if sid:
                file_counts[str(sid)] = int(cnt)

        assess_rows = db.scalars(
            select(Assessment).where(
                Assessment.submission_id.in_(sub_ids),
                Assessment.rubric_version == schema["version"],
            )
        ).all()
        for a in assess_rows:
            assess_by_sub.setdefault(a.submission_id, []).append(a)

    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow([
        "学号",
        "姓名",
        "卷次",
        "呈卷状态",
        "提交时间",
        "附件数",
        "自评分（15%）",
        "教师评分（30%）",
        "行业评分（15%）",
        "AI评分（40%）",
        "本卷状态",
        "本卷折算分",
    ])

    def _fmt_score(val: Optional[float]) -> str:
        r = round1(val)
        return f"{r:.1f}" if r is not None else "待评"

    vol_chars = "一二三四五六"
    for stu in students:
        for ch in chapters_list:
            cid = int(ch["id"])
            ch_label = f"卷{vol_chars[cid - 1]} · {ch['title']}"
            sub = latest_sub_map.get((int(stu.id), cid))
            if sub is None:
                writer.writerow([
                    _csv_safe_text_cell(stu.account),
                    _csv_safe_text_cell(stu.name),
                    _csv_safe_text_cell(ch_label),
                    _csv_safe_text_cell("未呈卷"),
                    "",
                    0,
                    "待评",
                    "待评",
                    "待评",
                    "待评",
                    _csv_safe_text_cell("待评"),
                    "待评",
                ])
                continue

            rec = build_submission_assessment_record(sub, assess_by_sub.get(sub.id, []), schema["version"])
            comp = rec["computed"]
            roles = comp["roles"]
            if comp.get("total") is not None:
                status_text = "正式定评"
                final_score = _fmt_score(comp.get("total"))
            elif comp.get("effectiveTotal") is not None:
                status_text = "阶段参考"
                final_score = _fmt_score(comp.get("effectiveTotal"))
            else:
                status_text = "待评"
                final_score = "待评"

            sub_time = format_beijing_time(sub.submitted_at) or ""
            writer.writerow([
                _csv_safe_text_cell(stu.account),
                _csv_safe_text_cell(stu.name),
                _csv_safe_text_cell(ch_label),
                _csv_safe_text_cell("已呈卷"),
                _csv_safe_text_cell(sub_time),
                int(file_counts.get(sub.id, 0)),
                _fmt_score(roles["self"].get("value")),
                _fmt_score(roles["teacher"].get("value")),
                _fmt_score(roles["industry"].get("value")),
                _fmt_score(roles["ai"].get("value")),
                _csv_safe_text_cell(status_text),
                final_score,
            ])

    csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers=_csv_export_headers(target_chapter),
    )


@router.get("/assessments")
def list_assessments(
    student_account: Optional[str] = Query(None),
    chapter_id: Optional[int] = Query(None, ge=1, le=6),
    submission_id: Optional[str] = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Submission)
        .options(joinedload(Submission.user))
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
            return {"ok": True, "records": []}
        stmt = stmt.where(Submission.user_id == target.id)

    if chapter_id is not None:
        stmt = stmt.where(Submission.chapter_id == chapter_id)
    if submission_id:
        stmt = stmt.where(Submission.id == submission_id)

    subs = db.scalars(stmt).unique().all()
    if not subs:
        return {"ok": True, "records": []}

    sub_ids = [s.id for s in subs]
    schema = load_rubric_schema()
    assess_rows = db.scalars(
        select(Assessment).where(
            Assessment.submission_id.in_(sub_ids),
            Assessment.rubric_version == schema["version"],
        )
    ).all()
    by_sub: Dict[str, List[Assessment]] = {}
    for row in assess_rows:
        by_sub.setdefault(row.submission_id, []).append(row)

    records = [build_submission_assessment_record(s, by_sub.get(s.id, []), schema["version"]) for s in subs]
    return {"ok": True, "records": records}


@router.put("/assessments/{submission_id}/seat/{seat}")
def save_assessment_seat(
    submission_id: str,
    seat: str,
    body: SeatReviewPayload,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if seat not in ("self", "teacher", "industry"):
        raise HTTPException(
            status_code=403,
            detail={"ok": False, "error": "INVALID_SEAT", "message": "该评价席位不可手动写入（AI 席位仅由循证评价接口写入）。"},
        )

    sub_meta = db.execute(
        select(Submission.id, Submission.user_id, Submission.chapter_id).where(Submission.id == submission_id)
    ).first()
    if not sub_meta:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})

    target_student_id = int(sub_meta.user_id)
    target_chapter_id = int(sub_meta.chapter_id)

    if seat == "self":
        if user.role != "student" or target_student_id != user.id:
            raise HTTPException(
                status_code=403,
                detail={"ok": False, "error": "FORBIDDEN", "message": "仅学生本人可提交自评席位。"},
            )
    elif seat == "teacher":
        if user.role != "teacher":
            raise HTTPException(
                status_code=403,
                detail={"ok": False, "error": "FORBIDDEN", "message": "仅校内任课教师可提交或修订教师评价席位。"},
            )
    elif seat == "industry":
        if user.role != "industry":
            raise HTTPException(
                status_code=403,
                detail={"ok": False, "error": "FORBIDDEN", "message": "仅行业导师可提交或修订行业评价席位。"},
            )

    schema = load_rubric_schema()
    rubric_ver = body.version or schema["version"]
    items_dict = {k: {"score": v.score, "evidence": v.evidence.strip()} for k, v in body.items.items()}
    review_obj = {
        "version": rubric_ver,
        "status": body.status,
        "items": items_dict,
        "reflection": body.reflection,
    }
    try:
        validate_review(target_chapter_id, seat, review_obj)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_REVIEW", "message": str(exc)},
        )

    # Serialize with concurrent student deletion using the unified user-level row lock (users -> child tables)
    locked_uid = db.scalar(select(User.id).where(User.id == target_student_id).with_for_update())
    if locked_uid is None:
        db.rollback()
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷或学生账号已不存在。"})

    sub = db.scalar(
        select(Submission)
        .options(joinedload(Submission.user))
        .where(Submission.id == submission_id)
        .execution_options(populate_existing=True)
    )
    if not sub:
        db.rollback()
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "呈卷记录不存在。"})

    existing = db.scalar(
        select(Assessment)
        .where(
            Assessment.user_id == sub.user_id,
            Assessment.chapter_id == sub.chapter_id,
            Assessment.submission_id == sub.id,
            Assessment.rubric_version == rubric_ver,
            Assessment.seat == seat,
        )
        .execution_options(populate_existing=True)
    )

    now = utcnow()
    current_updated_at = iso_utc(existing.updated_at or existing.created_at) if existing else ""

    def _load_latest_record_for_conflict() -> Dict[str, Any]:
        seats_now = db.scalars(
            select(Assessment)
            .where(
                Assessment.submission_id == sub.id,
                Assessment.rubric_version == rubric_ver,
            )
            .execution_options(populate_existing=True)
        ).all()
        return build_submission_assessment_record(sub, seats_now, rubric_ver)

    if existing and seat == "self" and existing.status == "submitted":
        latest_rec = _load_latest_record_for_conflict()
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "SELF_LOCKED",
                "message": "自评已正式提交并锁定，不可修改。",
                "latestUpdatedAt": current_updated_at,
                "record": latest_rec,
            },
        )

    if body.expectedUpdatedAt is not None and current_updated_at != body.expectedUpdatedAt:
        latest_rec = _load_latest_record_for_conflict()
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "DRAFT_CONFLICT",
                "message": "检测到另一页面已更新本卷自评，已为你刷新最新内容，请核对后再保存。",
                "latestUpdatedAt": current_updated_at,
                "record": latest_rec,
            },
        )

    if existing:
        prev_snapshot = _seat_to_review_dict(existing)
        hist = list(existing.history or [])
        hist.append(prev_snapshot)
        existing.history = hist
        existing.status = body.status
        existing.items = items_dict
        existing.reflection = body.reflection
        existing.evaluator_user_id = user.id
        existing.evaluator_account = user.account
        existing.evaluator_name = user.name
        existing.updated_at = now
        if body.status == "submitted":
            existing.submitted_at = now
    else:
        existing = Assessment(
            user_id=sub.user_id,
            chapter_id=sub.chapter_id,
            submission_id=sub.id,
            submission_version=sub.version,
            rubric_version=rubric_ver,
            seat=seat,
            status=body.status,
            items=items_dict,
            reflection=body.reflection,
            evaluator_user_id=user.id,
            evaluator_account=user.account,
            evaluator_name=user.name,
            history=[],
            updated_at=now,
            submitted_at=now if body.status == "submitted" else None,
        )
        db.add(existing)

    try:
        db.flush()
        all_seats = db.scalars(
            select(Assessment)
            .where(
                Assessment.submission_id == sub.id,
                Assessment.rubric_version == rubric_ver,
            )
            .execution_options(populate_existing=True)
        ).all()
        record = build_submission_assessment_record(sub, all_seats, rubric_ver)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={"ok": False, "error": "ASSESSMENT_CONFLICT", "message": "评分并发写入冲突，请刷新后重试。"},
        )

    return {"ok": True, "record": record}


@router.get("/portraits/me")
def get_my_portrait(
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    data = _compute_student_profile_from_db(db, user)
    return {"ok": True, **data}


@router.get("/portraits/students/{student_account}")
def get_student_portrait(
    student_account: str,
    _staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
):
    clean = student_account.strip()
    if clean.lower().startswith("stu_"):
        clean = clean[4:]
    student = db.scalar(select(User).where(User.account == clean, User.role == "student"))
    if not student:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "未找到该学生。"})
    data = _compute_student_profile_from_db(db, student)
    return {"ok": True, **data}


@router.get("/portraits/overview")
def get_course_overview(
    _staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
):
    """Aggregate overview across ALL students (strictly NO class filtering)."""
    schema = load_rubric_schema()
    students = list(
        db.scalars(select(User).where(User.role == "student").order_by(User.account.asc())).all()
    )
    student_summaries = []
    chapter_submission_counts = {int(c["id"]): 0 for c in schema["chapters"]}
    chapter_evaluated_counts = {int(c["id"]): 0 for c in schema["chapters"]}
    dim_values: Dict[str, List[float]] = {d["id"]: [] for d in schema["dimensions"]}
    effective_dim_values: Dict[str, List[float]] = {d["id"]: [] for d in schema["dimensions"]}
    course_scores: List[float] = []
    effective_course_scores: List[float] = []
    pending_submissions = 0

    for stu in students:
        data = _compute_student_profile_from_db(db, stu)
        prof = data["profile"]
        for ch_id in data["submittedChapters"]:
            chapter_submission_counts[ch_id] = chapter_submission_counts.get(ch_id, 0) + 1
        for ch in prof["chapters"]:
            if ch["total"] is not None:
                chapter_evaluated_counts[ch["id"]] = chapter_evaluated_counts.get(ch["id"], 0) + 1
            elif ch["id"] in data["submittedChapters"]:
                pending_submissions += 1
        for d in prof["dimensions"]:
            if d["value"] is not None:
                dim_values[d["id"]].append(d["value"])
            val_for_effective = d["value"] if d["value"] is not None else d.get("effectiveValue")
            if val_for_effective is not None:
                effective_dim_values[d["id"]].append(val_for_effective)
        if prof["course"] is not None:
            course_scores.append(prof["course"])
        if prof.get("effectiveCourse") is not None:
            effective_course_scores.append(prof["effectiveCourse"])

        student_summaries.append(
            {
                "account": stu.account,
                "studentId": f"stu_{stu.account}",
                "name": stu.name,
                "submittedChapters": data["submittedChapters"],
                "submittedCount": len(data["submittedChapters"]),
                "evaluatedChapters": sum(1 for c in prof["chapters"] if c["total"] is not None),
                "activeEvaluatedChapters": prof.get("activeChapters", 0),
                "courseDisplay": prof["courseDisplay"],
                "courseLevel": prof["courseLevel"],
                "effectiveCourseDisplay": prof.get("effectiveCourseDisplay"),
                "effectiveCourseLevel": prof.get("effectiveCourseLevel", "待评"),
                "indexDisplay": prof["indexDisplay"],
                "effectiveIndexDisplay": prof.get("effectiveIndexDisplay"),
                "profile": prof,
            }
        )

    course_dimensions = []
    for d in schema["dimensions"]:
        vals = dim_values[d["id"]]
        avg = (sum(vals) / len(vals)) if vals else None
        eff_vals = effective_dim_values[d["id"]]
        eff_avg = (sum(eff_vals) / len(eff_vals)) if eff_vals else None
        course_dimensions.append(
            {
                "id": d["id"],
                "label": d["label"],
                "weight": d["weight"],
                "average": avg,
                "display": round1(avg),
                "validSamples": len(vals),
                "effectiveAverage": eff_avg,
                "effectiveDisplay": round1(eff_avg),
                "effectiveValidSamples": len(eff_vals),
                "totalStudents": len(students),
            }
        )

    course_avg = (sum(course_scores) / len(course_scores)) if course_scores else None
    effective_course_avg = (sum(effective_course_scores) / len(effective_course_scores)) if effective_course_scores else None
    return {
        "ok": True,
        "version": schema["version"],
        "totalStudents": len(students),
        "pendingSubmissions": pending_submissions,
        "courseAverage": round1(course_avg),
        "effectiveCourseAverage": round1(effective_course_avg),
        "courseEvaluatedSamples": len(course_scores),
        "effectiveCourseSamples": len(effective_course_scores),
        "chapterStats": [
            {
                "id": c["id"],
                "title": c["title"],
                "weight": c["weight"],
                "submittedCount": chapter_submission_counts[c["id"]],
                "evaluatedCount": chapter_evaluated_counts[c["id"]],
            }
            for c in schema["chapters"]
        ],
        "dimensions": course_dimensions,
        "students": student_summaries,
    }
