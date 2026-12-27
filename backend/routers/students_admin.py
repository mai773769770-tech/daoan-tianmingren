"""Student roster & account management endpoints.

- NO class-based filtering anywhere: teachers and industry mentors see ALL students.
- Student management (add, bulk import, reset password, toggle active) is strictly teacher-only (403 for student & industry).
- Password resets and account deactivation atomically increment user.token_version to revoke all old sessions.
"""
from __future__ import annotations

import csv
import io
import logging
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, field_validator
from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.config import Settings
from backend.database import lock_account_writes, pg_advisory_lock_id
from backend.deps import get_app_settings, get_db, get_storage, require_roles, serialize_user
from backend.models import (
    AiAuditLog,
    AiSetting,
    Assessment,
    ChapterProgress,
    ReadingRecord,
    Submission,
    SubmissionFile,
    User,
    utcnow,
)
from backend.security import default_student_password, generate_random_student_password, hash_password
from backend.storage import StorageBackend

logger = logging.getLogger(__name__)
router = APIRouter(tags=["students"])

ACCOUNT_RE = re.compile(r"^[A-Za-z0-9_-]{3,40}$")
MAX_BULK_IMPORT_ROWS = 500
MAX_BATCH_DELETE_COUNT = 200
MAX_NAME_LEN = 100


class CreateStudentRequest(BaseModel):
    account: str = Field(..., min_length=3, max_length=40)
    name: str = Field(..., min_length=1, max_length=MAX_NAME_LEN)
    password: Optional[str] = Field(None, max_length=128)

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        s = (v or "").strip()
        if not s:
            raise ValueError("姓名不能为空。")
        if len(s) > MAX_NAME_LEN:
            raise ValueError(f"姓名长度不能超过 {MAX_NAME_LEN} 个字符。")
        return s

    @field_validator("password")
    @classmethod
    def _clean_pwd(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = v.strip()
        if len(s) < 6:
            raise ValueError("密码去除首尾空格后长度至少为 6 位。")
        return s


class ImportRow(BaseModel):
    account: str = Field(..., max_length=64)
    name: str = Field(..., max_length=200)


class BulkImportRequest(BaseModel):
    csv_text: Optional[str] = Field(None, max_length=200_000)
    rows: Optional[List[ImportRow]] = Field(None, max_length=MAX_BULK_IMPORT_ROWS + 1)


class ResetPasswordRequest(BaseModel):
    new_password: Optional[str] = Field(None, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _clean_pwd(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = v.strip()
        if len(s) < 6:
            raise ValueError("新密码去除首尾空格后长度至少为 6 位。")
        return s


class SetActiveRequest(BaseModel):
    is_active: bool


class SetChapterAccessRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    unlockAllChapters: StrictBool
    expectedUserId: Optional[StrictInt] = Field(None, gt=0)


class BatchDeleteStudentsRequest(BaseModel):
    accounts: Optional[List[Any]] = None
    ids: Optional[List[Any]] = None
    studentIds: Optional[List[Any]] = None
    confirmWithSubmissions: Any = None
    confirm_with_submissions: Any = None


def _initial_student_password(account: str, settings: Settings) -> str:
    """In production, generate a 10-char cryptographically random one-time password; in dev/demo keep last-6-digits convenience."""
    if settings.is_production:
        return generate_random_student_password(10)
    return default_student_password(account)


def _password_rule_text(settings: Settings) -> str:
    if settings.is_production:
        return "生产模式默认生成随机 10 位一次性初始口令（仅本次回执展示给教师分发），学生首次登录将强制要求修改密码。"
    return "默认初始密码为学号后6位（不足6位在左侧补0），学生首次登录将强制要求修改密码。"


def _student_summary_list(db: Session, settings: Optional[Settings] = None) -> List[Dict[str, Any]]:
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
                "defaultPasswordHint": (
                    "生产模式随机 10 位一次性口令（由教师分发）"
                    if (settings and settings.is_production)
                    else "学号后6位（不足6位左侧补0）"
                ),
            }
        )
    return result


@router.get("/students")
def list_all_students(
    _staff: User = Depends(require_roles("teacher", "industry")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    """Both teacher and industry mentor can view ALL students (no class isolation)."""
    return {"ok": True, "students": _student_summary_list(db, settings)}


@router.get("/admin/students")
def admin_list_students(
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    return {
        "ok": True,
        "passwordRule": _password_rule_text(settings),
        "students": _student_summary_list(db, settings),
    }


@router.post("/admin/students")
def admin_create_student(
    body: CreateStudentRequest,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
):
    account = body.account.strip()
    if account.lower().startswith("stu_"):
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_ACCOUNT", "message": "学号不能以系统保留前缀 stu_ 开头。"},
        )
    name = body.name.strip()
    if not ACCOUNT_RE.match(account):
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_ACCOUNT", "message": "学号需为 3~40 位字母、数字、下划线或短横线。"},
        )
    if not name or len(name) > MAX_NAME_LEN:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_NAME", "message": f"姓名需为 1~{MAX_NAME_LEN} 个字符。"},
        )
    lock_account_writes(db, [account])
    existing = db.scalar(select(User).where(func.lower(User.account) == account.lower()))
    if existing:
        raise HTTPException(
            status_code=409,
            detail={"ok": False, "error": "DUPLICATE_ACCOUNT", "message": f"学号 {account} 已存在。"},
        )

    initial_pwd = body.password.strip() if body.password else _initial_student_password(account, settings)
    user = User(
        account=account,
        name=name,
        role="student",
        password_hash=hash_password(initial_pwd),
        must_change_password=True,
        is_active=True,
        token_version=1,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={"ok": False, "error": "DUPLICATE_ACCOUNT", "message": f"学号 {account} 已存在。"},
        )
    db.refresh(user)
    return {
        "ok": True,
        "student": serialize_user(user),
        "initialPassword": initial_pwd,
        "oneTimePassword": initial_pwd,
        "message": f"已添加学生 {name}（{account}），一次性初始口令：{initial_pwd}",
    }


def _parse_import_lines(csv_text: str) -> List[Dict[str, str]]:
    text = (csv_text or "").replace("\ufeff", "").strip()
    if not text:
        return []
    rows: List[Dict[str, str]] = []
    for line_no, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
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
    settings: Settings = Depends(get_app_settings),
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
    if len(candidates) > MAX_BULK_IMPORT_ROWS:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "TOO_MANY_ROWS",
                "message": f"单次批量导入最多支持 {MAX_BULK_IMPORT_ROWS} 行（当前 {len(candidates)} 行），请分批导入。",
            },
        )

    created_by_idx: Dict[int, Dict[str, Any]] = {}
    skipped_by_idx: Dict[int, Dict[str, str]] = {}
    errors: List[Dict[str, str]] = []
    seen_accounts: set[str] = set()
    valid_rows: List[Dict[str, Any]] = []

    for idx, item in enumerate(candidates):
        account = item["account"]
        name = item["name"]
        line = item.get("line", "")
        if not account or not name:
            errors.append({"line": line, "account": account, "reason": "缺少学号或姓名"})
            continue
        if account.lower().startswith("stu_"):
            errors.append({"line": line, "account": account, "reason": "学号不能以系统保留前缀 stu_ 开头"})
            continue
        if not ACCOUNT_RE.match(account):
            errors.append({"line": line, "account": account, "reason": "学号格式无效（需3~40位字母数字）"})
            continue
        if len(name) > MAX_NAME_LEN:
            errors.append({"line": line, "account": account, "reason": f"姓名超过 {MAX_NAME_LEN} 字符上限"})
            continue
        acc_lower = account.lower()
        if acc_lower in seen_accounts:
            skipped_by_idx[idx] = {"account": account, "name": name, "reason": "本次名单内重复"}
            continue
        seen_accounts.add(acc_lower)
        valid_rows.append({"idx": idx, "account": account, "acc_lower": acc_lower, "name": name})

    if valid_rows:
        # Acquire all acct_write advisory locks in strictly ascending lock_id order before any DB writes
        # so reverse-order concurrent imports never deadlock (40P01) and legacy indexless DBs stay duplicate-free.
        lock_account_writes(db, [row["account"] for row in valid_rows])
        ordered_rows = sorted(
            valid_rows,
            key=lambda r: (pg_advisory_lock_id(f"acct_write:{r['acc_lower']}"), r["acc_lower"]),
        )
        for row in ordered_rows:
            account = row["account"]
            acc_lower = row["acc_lower"]
            name = row["name"]
            idx = row["idx"]

            existing = db.scalar(select(User.id).where(func.lower(User.account) == acc_lower))
            if existing is not None:
                skipped_by_idx[idx] = {"account": account, "name": name, "reason": "账号已存在"}
                continue

            initial_pwd = _initial_student_password(account, settings)
            user = User(
                account=account,
                name=name,
                role="student",
                password_hash=hash_password(initial_pwd),
                must_change_password=True,
                is_active=True,
                token_version=1,
            )
            try:
                with db.begin_nested():
                    db.add(user)
                    db.flush()
            except IntegrityError:
                skipped_by_idx[idx] = {"account": account, "name": name, "reason": "账号已存在"}
                continue
            created_by_idx[idx] = {"account": account, "name": name, "initialPassword": initial_pwd}

        db.commit()

    created = [created_by_idx[i] for i in sorted(created_by_idx)]
    skipped = [skipped_by_idx[i] for i in sorted(skipped_by_idx)]
    return {
        "ok": True,
        "createdCount": len(created),
        "skippedCount": len(skipped),
        "errorCount": len(errors),
        "created": created,
        "skipped": skipped,
        "errors": errors,
        "passwordRule": _password_rule_text(settings),
    }


@router.post("/admin/students/{account}/reset-password")
def admin_reset_student_password(
    account: str,
    body: Optional[ResetPasswordRequest] = None,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_app_settings),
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
    new_pwd = body.new_password.strip() if (body and body.new_password) else _initial_student_password(clean_acc, settings)
    # SQL atomic token_version increment prevents lost updates under concurrency
    db.execute(
        update(User)
        .where(User.id == student.id)
        .values(
            password_hash=hash_password(new_pwd),
            must_change_password=True,
            token_version=User.token_version + 1,
            updated_at=utcnow(),
        )
    )
    db.commit()
    db.refresh(student)
    return {
        "ok": True,
        "account": student.account,
        "name": student.name,
        "resetPassword": new_pwd,
        "oneTimePassword": new_pwd,
        "mustChangePassword": True,
        "message": f"已将 {student.name}（{student.account}）密码重置为一次性口令 {new_pwd}，旧登录会话已全部失效，下次登录须改密。",
    }


@router.patch("/admin/students/{account}/active")
def admin_set_student_active(
    account: str,
    body: SetActiveRequest,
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
    values: Dict[str, Any] = {
        "is_active": bool(body.is_active),
        "updated_at": utcnow(),
    }
    if not body.is_active:
        values["token_version"] = User.token_version + 1
    db.execute(update(User).where(User.id == student.id).values(**values))
    db.commit()
    db.refresh(student)
    return {"ok": True, "student": serialize_user(student)}


@router.patch("/admin/students/{account}/chapter-access")
def admin_set_student_chapter_access(
    account: str,
    body: SetChapterAccessRequest,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    """Toggle per-student unlock-all-chapters (Ch1~Ch6) entry permission (Scheme A, strictly teacher-only).

    - Exact account lookup ONLY (never strips stu_ prefix).
    - Rejects staff/industry accounts (including case-insensitive collisions) with 403.
    - Acquires FOR UPDATE row lock on users.id inside the transaction and checks optional expectedUserId (409).
    - Preserves all learning progress, gate thresholds, meditation locks, and submissions untouched.
    """
    if not account or not account.strip() or account != account.strip():
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_ACCOUNT", "message": "学号不能为空或包含首尾空格。"},
        )

    target = db.scalar(select(User).where(User.account == account))
    if target is None:
        ci_staff = db.scalar(
            select(User).where(User.role != "student", func.lower(User.account) == account.lower())
        )
        if ci_staff is not None:
            raise HTTPException(
                status_code=403,
                detail={
                    "ok": False,
                    "error": "FORBIDDEN_TARGET_ROLE",
                    "message": f"禁止修改教职或行业导师账号（{ci_staff.account}）的关卡权限。",
                },
            )
        raise HTTPException(
            status_code=404,
            detail={"ok": False, "error": "NOT_FOUND", "message": f"未找到学生账号 {account}。"},
        )

    if target.role != "student":
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "error": "FORBIDDEN_TARGET_ROLE",
                "message": f"禁止修改教职或行业导师账号（{target.account}）的关卡权限。",
            },
        )

    locked_user = db.scalar(
        select(User)
        .where(User.id == target.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if locked_user is None:
        db.rollback()
        raise HTTPException(
            status_code=404,
            detail={"ok": False, "error": "NOT_FOUND", "message": f"未找到学生账号 {account}。"},
        )
    if locked_user.role != "student":
        db.rollback()
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "error": "FORBIDDEN_TARGET_ROLE",
                "message": f"禁止修改教职或行业导师账号（{locked_user.account}）的关卡权限。",
            },
        )
    if locked_user.account != account or (
        body.expectedUserId is not None and int(locked_user.id) != int(body.expectedUserId)
    ):
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "TARGET_MISMATCH",
                "message": "目标学生账号标识已变更，本次未修改关卡权限，请刷新名单后重试。",
            },
        )

    enabled = bool(body.unlockAllChapters)
    locked_user.unlock_all_chapters = enabled
    locked_user.updated_at = utcnow()
    db.flush()

    student_snapshot = {
        "id": int(locked_user.id),
        "account": str(locked_user.account),
        "name": str(locked_user.name),
        "unlockAllChapters": enabled,
    }
    message = (
        f"已为 {student_snapshot['account']}（{student_snapshot['name']}）开放卷一～卷六全部关卡（入关门槛与禁字诀规则保持不变）。"
        if enabled
        else f"已将 {student_snapshot['account']}（{student_snapshot['name']}）恢复为按序解锁（已有进度与呈卷记录完整保留）。"
    )
    db.commit()

    return {
        "ok": True,
        "student": student_snapshot,
        "message": message,
    }


def _execute_students_delete(
    db: Session,
    storage: StorageBackend,
    target_user_ids: List[int],
    *,
    confirm_with_submissions: bool = False,
) -> Dict[str, Any]:
    """Atomically lock target student users (id ASC FOR UPDATE), verify live submission state,
    purge all related DB rows in strict FK order, collect deleted storage_keys via RETURNING,
    commit, and clean up disk attachments with honest failure reporting."""
    sorted_ids = sorted({int(uid) for uid in target_user_ids})
    if not sorted_ids:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "EMPTY_TARGETS", "message": "请至少选择一名要删除的学生账号。"},
        )

    try:
        # Step 1: Acquire deterministic row-level lock on target users (PostgreSQL FOR UPDATE; safe no-op on SQLite)
        locked_users = list(
            db.scalars(
                select(User)
                .where(User.id.in_(sorted_ids))
                .order_by(User.id.asc())
                .with_for_update()
            ).all()
        )
        if len(locked_users) != len(sorted_ids):
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "ok": False,
                    "error": "CONCURRENT_DELETE",
                    "message": "部分学生账号已被移除或状态变更，本次删除未执行，请刷新名单后重试。",
                },
            )

        non_students = [u.account for u in locked_users if u.role != "student"]
        if non_students:
            db.rollback()
            raise HTTPException(
                status_code=403,
                detail={
                    "ok": False,
                    "error": "FORBIDDEN_TARGET_ROLE",
                    "forbiddenAccounts": non_students,
                    "message": f"操作已取消：禁止删除教职或行业导师账号（{'、'.join(non_students)}）。",
                },
            )

        # Step 2: Under the user lock, re-check authoritative live submissions & assessments for Scheme A strong confirm
        sub_count_rows = db.execute(
            select(
                Submission.user_id,
                func.count(Submission.id),
                func.count(func.distinct(Submission.chapter_id)),
            )
            .where(Submission.user_id.in_(sorted_ids))
            .group_by(Submission.user_id)
        ).all()
        sub_counts = {int(uid): int(cnt) for uid, cnt, _ in sub_count_rows}
        ch_counts = {int(uid): int(ch_cnt) for uid, _, ch_cnt in sub_count_rows}

        assess_count_rows = db.execute(
            select(Assessment.user_id, func.count(Assessment.id))
            .where(Assessment.user_id.in_(sorted_ids))
            .group_by(Assessment.user_id)
        ).all()
        assess_counts = {int(uid): int(cnt) for uid, cnt in assess_count_rows}

        students_with_records: List[Dict[str, Any]] = []
        for u in locked_users:
            sc = sub_counts.get(int(u.id), 0)
            ac = assess_counts.get(int(u.id), 0)
            if sc > 0 or ac > 0:
                students_with_records.append(
                    {
                        "id": int(u.id),
                        "account": str(u.account),
                        "name": str(u.name),
                        "completedCount": ch_counts.get(int(u.id), 0),
                        "submissionCount": sc,
                        "submittedSeatsCount": ac,
                        "assessmentCount": ac,
                    }
                )

        if students_with_records and not confirm_with_submissions:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "ok": False,
                    "error": "SUBMISSIONS_EXIST_RECONFIRM",
                    "code": "SUBMISSIONS_EXIST_RECONFIRM",
                    "studentsWithRecords": students_with_records,
                    "studentsWithRecordsCount": len(students_with_records),
                    "message": f"检测到 {len(students_with_records)} 名学生存在最新呈卷或评分记录，请核对最新状态并勾选强确认后再执行彻底删除。",
                },
            )

        target_accounts = [str(u.account) for u in locked_users]
        deleted_meta = [{"id": int(u.id), "account": str(u.account), "name": str(u.name)} for u in locked_users]

        target_sub_ids = list(
            db.scalars(select(Submission.id).where(Submission.user_id.in_(sorted_ids))).all()
        )

        # Step 3: Strict child-to-parent deletion under lock (PostgreSQL & SQLite PRAGMA foreign_keys=ON safe)
        assess_cond = (
            or_(Assessment.user_id.in_(sorted_ids), Assessment.submission_id.in_(target_sub_ids))
            if target_sub_ids
            else Assessment.user_id.in_(sorted_ids)
        )
        res_assess = db.execute(delete(Assessment).where(assess_cond))
        db.execute(
            update(Assessment)
            .where(Assessment.evaluator_user_id.in_(sorted_ids))
            .values(evaluator_user_id=None)
        )

        file_cond = (
            or_(SubmissionFile.user_id.in_(sorted_ids), SubmissionFile.submission_id.in_(target_sub_ids))
            if target_sub_ids
            else SubmissionFile.user_id.in_(sorted_ids)
        )
        deleted_key_rows = list(
            db.scalars(delete(SubmissionFile).where(file_cond).returning(SubmissionFile.storage_key)).all()
        )
        deleted_file_recs = len(deleted_key_rows)
        candidate_keys = list(dict.fromkeys([k for k in deleted_key_rows if k]))
        if candidate_keys:
            retained_keys = set(
                db.scalars(
                    select(SubmissionFile.storage_key).where(SubmissionFile.storage_key.in_(candidate_keys))
                ).all()
            )
        else:
            retained_keys = set()
        keys_to_delete = [k for k in candidate_keys if k not in retained_keys]

        db.execute(
            update(Submission)
            .where(Submission.viewed_by.in_(sorted_ids))
            .values(viewed_by=None)
        )
        res_subs = db.execute(delete(Submission).where(Submission.user_id.in_(sorted_ids)))

        res_prog = db.execute(delete(ChapterProgress).where(ChapterProgress.user_id.in_(sorted_ids)))
        res_reading = db.execute(delete(ReadingRecord).where(ReadingRecord.user_id.in_(sorted_ids)))
        res_audit = db.execute(
            delete(AiAuditLog).where(
                or_(
                    AiAuditLog.user_id.in_(sorted_ids),
                    and_(AiAuditLog.role == "student", AiAuditLog.account.in_(target_accounts)),
                )
            )
        )
        db.execute(
            update(AiSetting)
            .where(AiSetting.updated_by_id.in_(sorted_ids))
            .values(updated_by_id=None)
        )

        res_users = db.execute(delete(User).where(User.id.in_(sorted_ids), User.role == "student"))
        if int(res_users.rowcount or 0) != len(sorted_ids):
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "ok": False,
                    "error": "CONCURRENT_DELETE",
                    "message": "部分学生账号状态已变更，本次删除未生效，请刷新列表后重试。",
                },
            )
        db.commit()
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        raise

    # Step 4: Remove disk attachments ONLY AFTER DB commit succeeds, tracking any failures honestly
    deleted_disk_files = 0
    failed_disk_keys: List[str] = []
    for key in keys_to_delete:
        try:
            if storage.delete_file(key):
                deleted_disk_files += 1
        except FileNotFoundError:
            pass
        except ValueError as exc:
            failed_disk_keys.append(key)
            logger.warning("Blocked unsafe storage_key during student delete: %s (%s)", key, exc)
        except Exception as exc:
            failed_disk_keys.append(key)
            logger.warning("Failed to unlink disk attachment %s after commit (needs retry): %s", key, exc)

    deleted_count = len(deleted_meta)
    deleted_subs = int(res_subs.rowcount or 0)
    failed_files = len(failed_disk_keys)
    if deleted_count == 1:
        one = deleted_meta[0]
        msg = f"已删除学生 {one['name']}（{one['account']}）"
    else:
        msg = f"已批量删除 {deleted_count} 名学生账号"
    if failed_files > 0:
        msg += f"（同步清理 {deleted_subs} 份呈卷与 {deleted_disk_files} 个附件），另有 {failed_files} 个附件磁盘清理失败，已记入服务端日志。"
    elif deleted_subs > 0 or deleted_disk_files > 0:
        msg += f"，同步彻底清理 {deleted_subs} 份呈卷与 {deleted_disk_files} 个附件。"
    else:
        msg += "。"

    return {
        "ok": True,
        "deletedCount": deleted_count,
        "deletedAccounts": target_accounts,
        "deletedStudents": deleted_meta,
        "deletedSubmissions": deleted_subs,
        "deletedAssessments": int(res_assess.rowcount or 0),
        "deletedProgress": int(res_prog.rowcount or 0),
        "deletedReadingRecords": int(res_reading.rowcount or 0),
        "deletedAuditLogs": int(res_audit.rowcount or 0),
        "deletedFiles": deleted_disk_files,
        "deletedFileRecords": deleted_file_recs,
        "failedFiles": failed_files,
        "message": msg,
    }


@router.post("/admin/students/batch-delete")
def admin_batch_delete_students(
    body: BatchDeleteStudentsRequest,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    raw_accounts_in = body.accounts if body.accounts is not None else []
    raw_ids_in = (body.ids if body.ids is not None else []) + (body.studentIds if body.studentIds is not None else [])

    # Strictly validate raw list length BEFORE any deduplication or resolution
    raw_total = len(raw_accounts_in) + len(raw_ids_in)
    if raw_total == 0:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "EMPTY_TARGETS", "message": "请至少选择一名要删除的学生账号。"},
        )
    if raw_total > MAX_BATCH_DELETE_COUNT:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "TOO_MANY_TARGETS",
                "message": f"单次批量删除最多支持 {MAX_BATCH_DELETE_COUNT} 条目标（当前 {raw_total} 条），请分批操作。",
            },
        )

    # Strictly validate every account item: non-empty exact string, no whitespace padding, no duplicates
    exact_accounts: List[str] = []
    seen_accounts: set[str] = set()
    for item in raw_accounts_in:
        if not isinstance(item, str) or not item.strip() or item != item.strip():
            raise HTTPException(
                status_code=400,
                detail={
                    "ok": False,
                    "error": "INVALID_TARGET",
                    "message": "批量删除列表包含空白或首尾含空格的无效学号，本次操作已整体取消。",
                },
            )
        if item in seen_accounts:
            raise HTTPException(
                status_code=400,
                detail={
                    "ok": False,
                    "error": "DUPLICATE_TARGETS",
                    "message": f"批量删除列表包含重复学号（{item}），本次操作已整体取消，请核对后重试。",
                },
            )
        seen_accounts.add(item)
        exact_accounts.append(item)

    # Strictly validate every ID item: reject JSON booleans, non-ints, <=0, and duplicates
    exact_ids: List[int] = []
    seen_ids: set[int] = set()
    for uid in raw_ids_in:
        if isinstance(uid, bool) or not isinstance(uid, int) or uid <= 0:
            raise HTTPException(
                status_code=400,
                detail={
                    "ok": False,
                    "error": "INVALID_TARGET",
                    "message": "批量删除列表包含非正整数或布尔类型的无效学生 ID，本次操作已整体取消。",
                },
            )
        if uid in seen_ids:
            raise HTTPException(
                status_code=400,
                detail={
                    "ok": False,
                    "error": "DUPLICATE_TARGETS",
                    "message": f"批量删除列表包含重复学生 ID（{uid}），本次操作已整体取消。",
                },
            )
        seen_ids.add(uid)
        exact_ids.append(uid)

    # Pre-validate ALL requested targets atomically before deleting anything
    matched_by_account: Dict[str, User] = {}
    forbidden_staff: List[str] = []

    if exact_accounts:
        exact_users = list(db.scalars(select(User).where(User.account.in_(exact_accounts))).all())
        for u in exact_users:
            matched_by_account[u.account] = u
            if u.role != "student" and u.account not in forbidden_staff:
                forbidden_staff.append(u.account)

        lower_targets = [a.lower() for a in exact_accounts]
        ci_staff = list(
            db.scalars(
                select(User).where(
                    User.role != "student",
                    func.lower(User.account).in_(lower_targets),
                )
            ).all()
        )
        for u in ci_staff:
            if u.account not in forbidden_staff:
                forbidden_staff.append(u.account)

    matched_by_id: Dict[int, User] = {}
    if exact_ids:
        id_users = list(db.scalars(select(User).where(User.id.in_(exact_ids))).all())
        for u in id_users:
            matched_by_id[int(u.id)] = u
            if u.role != "student" and u.account not in forbidden_staff:
                forbidden_staff.append(u.account)

    if forbidden_staff:
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "error": "FORBIDDEN_TARGET_ROLE",
                "forbiddenAccounts": forbidden_staff,
                "message": f"操作已全部取消：禁止删除教职或行业导师账号（{'、'.join(forbidden_staff)}）。",
            },
        )

    missing_accounts = [acc for acc in exact_accounts if acc not in matched_by_account]
    missing_ids = [uid for uid in exact_ids if uid not in matched_by_id]
    if missing_accounts or missing_ids:
        missing_labels = missing_accounts + [f"ID:{uid}" for uid in missing_ids]
        raise HTTPException(
            status_code=404,
            detail={
                "ok": False,
                "error": "NOT_FOUND",
                "missingAccounts": missing_accounts,
                "missingIds": missing_ids,
                "message": f"未找到以下学生账号，本次批量删除未执行：{'、'.join(missing_labels[:10])}{'等' if len(missing_labels) > 10 else ''}。",
            },
        )

    # Reject if different selectors (e.g., accounts + ids) resolve to the same user
    resolved_ids: List[int] = []
    seen_resolved_ids: set[int] = set()
    for acc in exact_accounts:
        uid = int(matched_by_account[acc].id)
        seen_resolved_ids.add(uid)
        resolved_ids.append(uid)
    for uid in exact_ids:
        real_uid = int(matched_by_id[uid].id)
        if real_uid in seen_resolved_ids:
            raise HTTPException(
                status_code=400,
                detail={
                    "ok": False,
                    "error": "DUPLICATE_TARGETS",
                    "message": "批量删除列表中的学号与学生 ID 指向同一学生，本次操作已整体取消。",
                },
            )
        seen_resolved_ids.add(real_uid)
        resolved_ids.append(real_uid)

    # Strictly validate confirmWithSubmissions / confirm_with_submissions as explicit JSON booleans
    # (explicit JSON null is rejected with 400; omitted field defaults to False)
    camel_provided = "confirmWithSubmissions" in body.model_fields_set
    snake_provided = "confirm_with_submissions" in body.model_fields_set
    c_camel = body.confirmWithSubmissions if camel_provided else None
    c_snake = body.confirm_with_submissions if snake_provided else None
    if camel_provided and not isinstance(c_camel, bool):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "INVALID_CONFIRM_FLAG",
                "message": "confirmWithSubmissions 必须为显式布尔值（true/false），不可为 null 或数字/字符串。",
            },
        )
    if snake_provided and not isinstance(c_snake, bool):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "INVALID_CONFIRM_FLAG",
                "message": "confirm_with_submissions 必须为显式布尔值（true/false），不可为 null 或数字/字符串。",
            },
        )
    if camel_provided and snake_provided and c_camel != c_snake:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "CONFLICTING_CONFIRM_FLAGS",
                "message": "confirmWithSubmissions 与 confirm_with_submissions 取值不一致。",
            },
        )
    effective_confirm = bool(c_camel) if camel_provided else (bool(c_snake) if snake_provided else False)

    return _execute_students_delete(
        db,
        storage,
        resolved_ids,
        confirm_with_submissions=effective_confirm,
    )


def _parse_strict_bool_query(raw: Optional[str], field_name: str) -> Optional[bool]:
    if raw is None:
        return None
    if raw == "true":
        return True
    if raw == "false":
        return False
    raise HTTPException(
        status_code=400,
        detail={
            "ok": False,
            "error": "INVALID_CONFIRM_FLAG",
            "message": f"{field_name} 仅接受严格的布尔字面量 true 或 false。",
        },
    )


@router.delete("/admin/students/{account}")
def admin_delete_student(
    account: str,
    confirm_with_submissions_raw: Optional[str] = Query(None, alias="confirmWithSubmissions"),
    confirm_with_submissions_snake_raw: Optional[str] = Query(None, alias="confirm_with_submissions"),
    expected_user_id: Optional[int] = Query(None, alias="expectedUserId"),
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    confirm_with_submissions = _parse_strict_bool_query(confirm_with_submissions_raw, "confirmWithSubmissions")
    confirm_with_submissions_snake = _parse_strict_bool_query(
        confirm_with_submissions_snake_raw, "confirm_with_submissions"
    )
    if (
        confirm_with_submissions is not None
        and confirm_with_submissions_snake is not None
        and confirm_with_submissions != confirm_with_submissions_snake
    ):
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "CONFLICTING_CONFIRM_FLAGS",
                "message": "confirmWithSubmissions 与 confirm_with_submissions 取值不一致。",
            },
        )
    if not account or not account.strip() or account != account.strip():
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_ACCOUNT", "message": "学号不能为空或包含首尾空格。"},
        )

    # Exact match ONLY (NEVER strip stu_ prefix or rewrite account aliases)
    target = db.scalar(select(User).where(User.account == account))
    if target is None:
        ci_staff = db.scalar(
            select(User).where(User.role != "student", func.lower(User.account) == account.lower())
        )
        if ci_staff is not None:
            raise HTTPException(
                status_code=403,
                detail={
                    "ok": False,
                    "error": "FORBIDDEN_TARGET_ROLE",
                    "message": f"禁止删除教职或行业导师账号（{ci_staff.account}）。",
                },
            )
        raise HTTPException(
            status_code=404,
            detail={"ok": False, "error": "NOT_FOUND", "message": f"未找到学生账号 {account}。"},
        )

    if target.role != "student":
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "error": "FORBIDDEN_TARGET_ROLE",
                "message": f"禁止删除教职或行业导师账号（{target.account}）。",
            },
        )

    if expected_user_id is not None and int(target.id) != int(expected_user_id):
        raise HTTPException(
            status_code=409,
            detail={
                "ok": False,
                "error": "TARGET_MISMATCH",
                "message": "目标学生账号标识已变更，本次未执行删除，请刷新名单后重试。",
            },
        )

    effective_confirm = (
        bool(confirm_with_submissions)
        if confirm_with_submissions is not None
        else (bool(confirm_with_submissions_snake) if confirm_with_submissions_snake is not None else False)
    )
    return _execute_students_delete(
        db,
        storage,
        [int(target.id)],
        confirm_with_submissions=effective_confirm,
    )
