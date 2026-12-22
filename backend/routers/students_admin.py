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

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.orm import Session

from backend.config import Settings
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


class BatchDeleteStudentsRequest(BaseModel):
    accounts: Optional[List[str]] = Field(None, max_length=2000)
    ids: Optional[List[int]] = Field(None, max_length=2000)


def _normalize_account(raw: str) -> str:
    clean = str(raw or "").strip()
    if clean.lower().startswith("stu_"):
        clean = clean[4:].strip()
    return clean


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
        account = account[4:]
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
    existing = db.scalar(select(User).where(User.account == account))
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
    db.commit()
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
        if len(name) > MAX_NAME_LEN:
            errors.append({"line": line, "account": account, "reason": f"姓名超过 {MAX_NAME_LEN} 字符上限"})
            continue
        if account in seen_accounts:
            skipped.append({"account": account, "name": name, "reason": "本次名单内重复"})
            continue
        seen_accounts.add(account)

        existing = db.scalar(select(User).where(User.account == account))
        if existing:
            skipped.append({"account": account, "name": name, "reason": "账号已存在"})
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


def _execute_students_delete(
    db: Session,
    storage: StorageBackend,
    target_students: List[User],
) -> Dict[str, Any]:
    """Atomically purge student accounts, all related DB rows in strict FK order, and disk files post-commit."""
    non_students = [u.account for u in target_students if u.role != "student"]
    if non_students:
        raise HTTPException(
            status_code=403,
            detail={
                "ok": False,
                "error": "FORBIDDEN_TARGET_ROLE",
                "message": f"操作已取消：禁止删除教职或行业导师账号（{'、'.join(non_students)}）。",
            },
        )

    target_ids = [int(u.id) for u in target_students]
    target_accounts = [str(u.account) for u in target_students]
    deleted_meta = [{"account": str(u.account), "name": str(u.name)} for u in target_students]

    try:
        target_sub_ids = list(
            db.scalars(select(Submission.id).where(Submission.user_id.in_(target_ids))).all()
        )

        file_cond = (
            or_(SubmissionFile.user_id.in_(target_ids), SubmissionFile.submission_id.in_(target_sub_ids))
            if target_sub_ids
            else SubmissionFile.user_id.in_(target_ids)
        )
        file_rows = list(
            db.execute(select(SubmissionFile.id, SubmissionFile.storage_key).where(file_cond)).all()
        )
        target_file_ids = [row[0] for row in file_rows]
        candidate_keys = list(dict.fromkeys([row[1] for row in file_rows if row[1]]))
        if candidate_keys:
            retained_keys = set(
                db.scalars(
                    select(SubmissionFile.storage_key).where(
                        SubmissionFile.storage_key.in_(candidate_keys),
                        ~SubmissionFile.id.in_(target_file_ids),
                    )
                ).all()
            )
        else:
            retained_keys = set()
        keys_to_delete = [k for k in candidate_keys if k not in retained_keys]

        # Strict child-to-parent deletion order (PostgreSQL & SQLite PRAGMA foreign_keys=ON safe)
        assess_cond = (
            or_(Assessment.user_id.in_(target_ids), Assessment.submission_id.in_(target_sub_ids))
            if target_sub_ids
            else Assessment.user_id.in_(target_ids)
        )
        res_assess = db.execute(delete(Assessment).where(assess_cond))
        db.execute(
            update(Assessment)
            .where(Assessment.evaluator_user_id.in_(target_ids))
            .values(evaluator_user_id=None)
        )

        res_files = db.execute(delete(SubmissionFile).where(file_cond))

        db.execute(
            update(Submission)
            .where(Submission.viewed_by.in_(target_ids))
            .values(viewed_by=None)
        )
        res_subs = db.execute(delete(Submission).where(Submission.user_id.in_(target_ids)))

        res_prog = db.execute(delete(ChapterProgress).where(ChapterProgress.user_id.in_(target_ids)))
        res_reading = db.execute(delete(ReadingRecord).where(ReadingRecord.user_id.in_(target_ids)))
        res_audit = db.execute(
            delete(AiAuditLog).where(
                or_(
                    AiAuditLog.user_id.in_(target_ids),
                    and_(AiAuditLog.role == "student", AiAuditLog.account.in_(target_accounts)),
                )
            )
        )
        db.execute(
            update(AiSetting)
            .where(AiSetting.updated_by_id.in_(target_ids))
            .values(updated_by_id=None)
        )

        res_users = db.execute(delete(User).where(User.id.in_(target_ids), User.role == "student"))
        if int(res_users.rowcount or 0) != len(target_ids):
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

    # Remove disk attachments ONLY AFTER transaction commit succeeds
    deleted_disk_files = 0
    for key in keys_to_delete:
        try:
            if storage.delete_file(key):
                deleted_disk_files += 1
        except FileNotFoundError:
            pass
        except ValueError as exc:
            logger.warning("Blocked unsafe storage_key during student delete: %s (%s)", key, exc)
        except Exception as exc:
            logger.warning("Failed to unlink disk attachment %s after commit: %s", key, exc)

    deleted_count = len(deleted_meta)
    deleted_subs = int(res_subs.rowcount or 0)
    deleted_file_recs = int(res_files.rowcount or 0)
    if deleted_count == 1:
        one = deleted_meta[0]
        msg = f"已彻底删除学生 {one['name']}（{one['account']}）"
    else:
        msg = f"已批量彻底删除 {deleted_count} 名学生账号"
    if deleted_subs > 0 or deleted_disk_files > 0:
        msg += f"，同步清理 {deleted_subs} 份呈卷与 {deleted_disk_files} 个附件。"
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
        "message": msg,
    }


@router.post("/admin/students/batch-delete")
def admin_batch_delete_students(
    body: BatchDeleteStudentsRequest,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    raw_accounts = body.accounts or []
    raw_ids = body.ids or []

    dedup_accounts: List[str] = []
    seen_acc: set[str] = set()
    for item in raw_accounts:
        acc = _normalize_account(item)
        if acc and acc not in seen_acc:
            seen_acc.add(acc)
            dedup_accounts.append(acc)

    dedup_ids: List[int] = []
    seen_ids: set[int] = set()
    for uid in raw_ids:
        if isinstance(uid, bool):
            continue
        iv = int(uid)
        if iv > 0 and iv not in seen_ids:
            seen_ids.add(iv)
            dedup_ids.append(iv)

    total_requested = len(dedup_accounts) + len(dedup_ids)
    if total_requested == 0:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "EMPTY_TARGETS", "message": "请至少选择一名要删除的学生账号。"},
        )
    if total_requested > MAX_BATCH_DELETE_COUNT:
        raise HTTPException(
            status_code=400,
            detail={
                "ok": False,
                "error": "TOO_MANY_TARGETS",
                "message": f"单次批量删除最多支持 {MAX_BATCH_DELETE_COUNT} 名学生（当前 {total_requested} 名），请分批操作。",
            },
        )

    # Pre-validate ALL requested targets before deleting anything
    matched_by_account: Dict[str, User] = {}
    forbidden_staff: List[str] = []

    if dedup_accounts:
        exact_users = list(db.scalars(select(User).where(User.account.in_(dedup_accounts))).all())
        for u in exact_users:
            matched_by_account[u.account] = u

        lower_targets = [a.lower() for a in dedup_accounts]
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
    if dedup_ids:
        id_users = list(db.scalars(select(User).where(User.id.in_(dedup_ids))).all())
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

    missing_accounts = [acc for acc in dedup_accounts if acc not in matched_by_account]
    missing_ids = [uid for uid in dedup_ids if uid not in matched_by_id]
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

    resolved: List[User] = []
    seen_resolved_ids: set[int] = set()
    for acc in dedup_accounts:
        u = matched_by_account[acc]
        if u.id not in seen_resolved_ids:
            seen_resolved_ids.add(u.id)
            resolved.append(u)
    for uid in dedup_ids:
        u = matched_by_id[uid]
        if u.id not in seen_resolved_ids:
            seen_resolved_ids.add(u.id)
            resolved.append(u)

    return _execute_students_delete(db, storage, resolved)


@router.delete("/admin/students/{account}")
def admin_delete_student(
    account: str,
    _teacher: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    clean_acc = _normalize_account(account)
    if not clean_acc:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_ACCOUNT", "message": "学号不能为空。"},
        )

    target = db.scalar(select(User).where(User.account == clean_acc))
    if target is None:
        ci_staff = db.scalar(
            select(User).where(User.role != "student", func.lower(User.account) == clean_acc.lower())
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
            detail={"ok": False, "error": "NOT_FOUND", "message": f"未找到学生账号 {clean_acc}。"},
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

    return _execute_students_delete(db, storage, [target])
