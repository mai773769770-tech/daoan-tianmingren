"""Student roster & account management endpoints.

- NO class-based filtering anywhere: teachers and industry mentors see ALL students.
- Student management (add, bulk import, reset password) is strictly teacher-only (403 for student & industry).
"""
from __future__ import annotations

import csv
import io
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.deps import get_db, require_roles, serialize_user
from backend.models import Assessment, ChapterProgress, Submission, User, utcnow
from backend.security import default_student_password, hash_password

router = APIRouter(tags=["students"])

ACCOUNT_RE = re.compile(r"^[A-Za-z0-9_-]{3,40}$")


class CreateStudentRequest(BaseModel):
    account: str = Field(..., min_length=3, max_length=40)
    name: str = Field(..., min_length=1, max_length=100)
    password: Optional[str] = Field(None, min_length=6, max_length=128)


class ImportRow(BaseModel):
    account: str
    name: str


class BulkImportRequest(BaseModel):
    csv_text: Optional[str] = None
    rows: Optional[List[ImportRow]] = None


class ResetPasswordRequest(BaseModel):
    new_password: Optional[str] = Field(None, min_length=6, max_length=128)


def _student_summary_list(db: Session) -> List[Dict[str, Any]]:
    students = list(
        db.scalars(select(User).where(User.role == "student").order_by(User.account.asc())).all()
    )
    if not students:
        return []

    sub_rows = db.execute(
        select(Submission.user_id, Submission.chapter_id, func.count(Submission.id))
        .group_by(Submission.user_id, Submission.chapter_id)
    ).all()
    done_chapters_by_uid: Dict[int, set] = {}
    sub_count_by_uid: Dict[int, int] = {}
    for uid, ch_id, cnt in sub_rows:
        done_chapters_by_uid.setdefault(uid, set()).add(int(ch_id))
        sub_count_by_uid[uid] = sub_count_by_uid.get(uid, 0) + int(cnt)

    prog_rows = db.scalars(select(ChapterProgress)).all()
    prog_by_uid: Dict[int, Dict[int, ChapterProgress]] = {}
    for p in prog_rows:
        prog_by_uid.setdefault(p.user_id, {})[p.chapter_id] = p

    assess_rows = db.scalars(select(Assessment).where(Assessment.status == "submitted")).all()
    seats_by_uid: Dict[int, int] = {}
    for a in assess_rows:
        seats_by_uid[a.user_id] = seats_by_uid.get(a.user_id, 0) + 1

    result = []
    for stu in students:
        done_chs = sorted(done_chapters_by_uid.get(stu.id, set()))
        result.append(
            {
                **serialize_user(stu),
                "no": stu.account,
                "completedChapters": done_chs,
                "completedCount": len(done_chs),
                "submissionCount": sub_count_by_uid.get(stu.id, 0),
                "submittedSeatsCount": seats_by_uid.get(stu.id, 0),
                "activeChapterCount": len(prog_by_uid.get(stu.id, {})),
                "defaultPasswordHint": "学号后6位（不足6位左侧补0）",
            }
        )
    return result


@router.get("/students")
def list_all_students(
    _staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
):
    """Both teacher and industry mentor can view ALL students (no class isolation)."""
    return {"ok": True, "students": _student_summary_list(db)}


@router.get("/admin/students")
def admin_list_students(
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    return {
        "ok": True,
        "passwordRule": "默认初始密码为学号后6位（不足6位在左侧补0），学生首次登录将提示修改密码。",
        "students": _student_summary_list(db),
    }


@router.post("/admin/students")
def admin_create_student(
    body: CreateStudentRequest,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    account = body.account.strip()
    if account.lower().startswith("stu_"):
        account = account[4:]
    name = body.name.strip()
    if not ACCOUNT_RE.match(account):
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_ACCOUNT", "message": "学号需为 3~40 位字母、数字、下划线或短横线。"},
        )
    if not name:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_NAME", "message": "姓名不能为空。"},
        )
    existing = db.scalar(select(User).where(User.account == account))
    if existing:
        raise HTTPException(
            status_code=409,
            detail={"ok": False, "error": "DUPLICATE_ACCOUNT", "message": f"学号 {account} 已存在。"},
        )

    initial_pwd = body.password.strip() if body.password else default_student_password(account)
    user = User(
        account=account,
        name=name,
        role="student",
        password_hash=hash_password(initial_pwd),
        must_change_password=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {
        "ok": True,
        "student": serialize_user(user),
        "initialPassword": initial_pwd,
        "message": f"已添加学生 {name}（{account}），初始密码：{initial_pwd}",
    }


def _parse_import_lines(csv_text: str) -> List[Dict[str, str]]:
    text = (csv_text or "").replace("\ufeff", "").strip()
    if not text:
        return []
    rows: List[Dict[str, str]] = []
    # Support comma, Chinese comma, tab, or whitespace separation
    for line_no, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        # Detect header line
        if line_no == 1 and ("学号" in line or "account" in line.lower()):
            continue
        normalized = line.replace("，", ",").replace("\t", ",")
        if "," in normalized:
            parsed = next(csv.reader(io.StringIO(normalized)))
            parts = [p.strip() for p in parsed if p.strip()]
        else:
            parts = [p.strip() for p in re.split(r"\s+", line) if p.strip()]
        if len(parts) < 2:
            rows.append({"account": parts[0] if parts else "", "name": "", "line": str(line_no)})
        else:
            rows.append({"account": parts[0], "name": parts[1], "line": str(line_no)})
    return rows


@router.post("/admin/students/import")
def admin_import_students(
    body: BulkImportRequest,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    candidates: List[Dict[str, str]] = []
    if body.rows:
        for idx, r in enumerate(body.rows, start=1):
            candidates.append({"account": r.account.strip(), "name": r.name.strip(), "line": str(idx)})
    elif body.csv_text:
        candidates = _parse_import_lines(body.csv_text)
    else:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "EMPTY_IMPORT", "message": "请粘贴或上传学生名单（每行：学号,姓名）。"},
        )

    if not candidates:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "EMPTY_IMPORT", "message": "未识别到有效的学生名单行。"},
        )

    created: List[Dict[str, Any]] = []
    skipped: List[Dict[str, str]] = []
    errors: List[Dict[str, str]] = []
    seen_accounts = set()

    for item in candidates:
        account = item["account"]
        if account.lower().startswith("stu_"):
            account = account[4:]
        name = item["name"]
        line = item.get("line", "")
        if not account or not name:
            errors.append({"line": line, "account": account, "reason": "缺少学号或姓名"})
            continue
        if not ACCOUNT_RE.match(account):
            errors.append({"line": line, "account": account, "reason": "学号格式无效（需3~40位字母数字）"})
            continue
        if account in seen_accounts:
            skipped.append({"account": account, "name": name, "reason": "本次名单内重复"})
            continue
        seen_accounts.add(account)

        existing = db.scalar(select(User).where(User.account == account))
        if existing:
            skipped.append({"account": account, "name": name, "reason": "账号已存在"})
            continue

        initial_pwd = default_student_password(account)
        user = User(
            account=account,
            name=name,
            role="student",
            password_hash=hash_password(initial_pwd),
            must_change_password=True,
            is_active=True,
        )
        db.add(user)
        created.append({"account": account, "name": name, "initialPassword": initial_pwd})

    db.commit()
    return {
        "ok": True,
        "createdCount": len(created),
        "skippedCount": len(skipped),
        "errorCount": len(errors),
        "created": created,
        "skipped": skipped,
        "errors": errors,
        "passwordRule": "默认初始密码为学号后6位（不足6位左侧补0），首次登录须修改密码。",
    }


@router.post("/admin/students/{account}/reset-password")
def admin_reset_student_password(
    account: str,
    body: Optional[ResetPasswordRequest] = None,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    clean_acc = account.strip()
    if clean_acc.lower().startswith("stu_"):
        clean_acc = clean_acc[4:]
    student = db.scalar(select(User).where(User.account == clean_acc, User.role == "student"))
    if not student:
        raise HTTPException(
            status_code=404,
            detail={"ok": False, "error": "NOT_FOUND", "message": f"未找到学生账号 {clean_acc}。"},
        )
    new_pwd = body.new_password.strip() if (body and body.new_password) else default_student_password(clean_acc)
    student.password_hash = hash_password(new_pwd)
    student.must_change_password = True
    student.updated_at = utcnow()
    db.commit()
    return {
        "ok": True,
        "account": student.account,
        "name": student.name,
        "resetPassword": new_pwd,
        "mustChangePassword": True,
        "message": f"已将 {student.name}（{student.account}）密码重置为 {new_pwd}，下次登录将提示改密。",
    }
