"""Streaming file upload & role-authenticated XSS-safe download endpoints (200MB max)."""
from __future__ import annotations

import asyncio
import logging
import threading
import uuid
from typing import AsyncIterator, Dict, Optional
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from backend.config import Settings
from backend.deps import get_app_settings, get_current_user, get_db, get_storage, require_roles, require_roles_no_session
from backend.models import SubmissionFile, User, utcnow
from backend.storage import (
    CANONICAL_MIME_BY_EXT,
    InvalidMagicError,
    LocalDiskStorage,
    SAFE_INLINE_IMAGE_MIMES,
    StorageBackend,
    UploadTooLargeError,
    validate_upload_extension,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/files", tags=["files"])

STREAM_CHUNK_BYTES = 128 * 1024  # 128 KiB chunks -> constant <1MB memory footprint on 2c2g


def serialize_file(f: SubmissionFile, api_prefix: str = "/api") -> Dict:
    return {
        "id": f.id,
        "serverId": f.id,
        "submissionId": f.submission_id,
        "chapterId": f.chapter_id,
        "kind": f.kind,
        "name": f.original_name,
        "originalName": f.original_name,
        "mimeType": f.mime_type,
        "type": f.mime_type,
        "size": f.size_bytes,
        "sizeBytes": f.size_bytes,
        "sha256": f.sha256,
        "downloadUrl": f"{api_prefix}/files/{f.id}/download",
        "createdAt": f.created_at.isoformat() if f.created_at else None,
    }


def _detect_api_prefix(request: Request) -> str:
    path = request.url.path or ""
    if path.startswith("/daoan/api"):
        return "/daoan/api"
    return "/api"


async def _iter_upload_chunks(upload: UploadFile) -> AsyncIterator[bytes]:
    while True:
        chunk = await upload.read(STREAM_CHUNK_BYTES)
        if not chunk:
            break
        yield chunk


@router.post("/upload")
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    chapter_id: int = Form(...),
    kind: str = Form("attachment"),
    user: User = Depends(require_roles_no_session("student")),
    storage: StorageBackend = Depends(get_storage),
    settings: Settings = Depends(get_app_settings),
):
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    original_name = (file.filename or "").strip()
    if not original_name:
        raise HTTPException(status_code=400, detail={"ok": False, "error": "EMPTY_FILENAME", "message": "文件名不能为空。"})
    try:
        ext = validate_upload_extension(original_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_FILE_TYPE", "message": str(exc)})

    try:
        stored = await storage.put_stream(
            _iter_upload_chunks(file),
            original_name,
            namespace=f"ch{chapter_id}",
            max_bytes=settings.max_upload_bytes,
            ext=ext,
        )
    except UploadTooLargeError as exc:
        raise HTTPException(
            status_code=413,
            detail={"ok": False, "error": "FILE_TOO_LARGE", "message": str(exc)},
        )
    except InvalidMagicError as exc:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "INVALID_FILE_CONTENT", "message": str(exc)},
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"ok": False, "error": "EMPTY_FILE", "message": str(exc)},
        )
    finally:
        try:
            await file.close()
        except BaseException:
            pass

    # Derive canonical safe MIME type from verified extension rather than trusting client Content-Type
    mime_type = CANONICAL_MIME_BY_EXT.get(ext, "application/octet-stream").split(";")[0]
    prefix = _detect_api_prefix(request)
    user_id = int(user.id)
    session_factory = request.app.state.session_factory
    persist_cancel = threading.Event()
    persist_entered = threading.Event()
    persist_done = threading.Event()
    persist_state = {"committed": False}

    def _persist_upload_row() -> Optional[Dict]:
        persist_entered.set()
        try:
            if persist_cancel.is_set():
                return None
            with session_factory() as db:
                # Serialize with concurrent student deletion via user-level row lock off the ASGI event loop
                locked_uid = db.scalar(
                    select(User.id)
                    .where(User.id == user_id, User.is_active.is_(True))
                    .with_for_update()
                )
                if locked_uid is None or persist_cancel.is_set():
                    db.rollback()
                    return None
                rec = SubmissionFile(
                    id="file_" + uuid.uuid4().hex[:20],
                    user_id=user_id,
                    submission_id=None,
                    chapter_id=chapter_id,
                    kind=(kind or "attachment").strip()[:32],
                    original_name=original_name[:255],
                    storage_key=stored.storage_key,
                    mime_type=mime_type[:128],
                    size_bytes=stored.size_bytes,
                    sha256=stored.sha256,
                    created_at=utcnow(),
                )
                db.add(rec)
                db.flush()
                if persist_cancel.is_set():
                    db.rollback()
                    return None
                # Serialize BEFORE commit so a concurrent post-commit delete cannot break a post-commit refresh()
                payload = serialize_file(rec, prefix)
                db.commit()
                persist_state["committed"] = True
                return payload
        finally:
            persist_done.set()

    def _cleanup_staged_disk_file_sync(reason: str) -> None:
        if persist_state["committed"]:
            logger.warning(
                "UPLOAD_CANCELLED_AFTER_COMMIT: keeping committed storage_key=%s (%s)",
                stored.storage_key,
                reason,
            )
            return
        try:
            storage.delete_file(stored.storage_key)
        except FileNotFoundError:
            pass
        except Exception as cleanup_exc:
            logger.error(
                "ORPHAN_DISK_FILE: failed to unlink staged upload storage_key=%s (%s): %s",
                stored.storage_key,
                reason,
                cleanup_exc,
            )

    try:
        file_payload = await run_in_threadpool(_persist_upload_row)
    except BaseException as exc:
        # Synchronously wait for the in-flight DB thread (if entered) to finish BEFORE deciding
        # whether to unlink the physical file: if DB commit succeeded, keep the file (100% DB-disk
        # consistency); if DB rolled back / never started, unlink immediately (0 orphan files).
        persist_cancel.set()
        if persist_entered.is_set():
            persist_done.wait(timeout=15.0)
        _cleanup_staged_disk_file_sync(f"db_persist_{type(exc).__name__}")
        raise

    if file_payload is None:
        _cleanup_staged_disk_file_sync("user_deleted_during_upload")
        raise HTTPException(
            status_code=401,
            detail={"ok": False, "error": "UNAUTHORIZED", "message": "账号已失效或已被删除，上传已取消。"},
        )

    return {"ok": True, "file": file_payload}


@router.get("/{file_id}/download")
def download_file(
    file_id: str,
    download: bool = Query(False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    rec = db.get(SubmissionFile, file_id)
    if not rec:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "附件不存在。"})

    if user.role == "student" and rec.user_id != user.id:
        raise HTTPException(
            status_code=403,
            detail={"ok": False, "error": "FORBIDDEN", "message": "学生仅可下载本人上传的附件。"},
        )

    if not storage.exists(rec.storage_key):
        raise HTTPException(status_code=404, detail={"ok": False, "error": "FILE_MISSING", "message": "存储文件已丢失。"})

    encoded_name = quote(rec.original_name)
    is_safe_raster = rec.mime_type in SAFE_INLINE_IMAGE_MIMES
    if is_safe_raster and not download:
        disposition = f"inline; filename*=UTF-8''{encoded_name}"
    else:
        disposition = f"attachment; filename*=UTF-8''{encoded_name}"

    headers = {
        "Content-Disposition": disposition,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "private, max-age=300",
    }

    if isinstance(storage, LocalDiskStorage):
        path = storage.resolve_path(rec.storage_key)
        return FileResponse(path=str(path), media_type=rec.mime_type, headers=headers)

    stream = storage.open_file(rec.storage_key)
    return StreamingResponse(stream, media_type=rec.mime_type, headers=headers)


@router.delete("/{file_id}")
def delete_draft_file(
    file_id: str,
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    rec = db.get(SubmissionFile, file_id)
    if not rec or rec.user_id != user.id:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "附件不存在。"})
    if rec.submission_id is not None:
        raise HTTPException(
            status_code=409,
            detail={"ok": False, "error": "LOCKED_FILE", "message": "已随正式呈卷封存的附件不可删除。"},
        )
    storage_key = rec.storage_key
    # Conditional SQL DELETE prevents deleting a file that a concurrent submission just bound
    res = db.execute(
        delete(SubmissionFile).where(
            SubmissionFile.id == file_id,
            SubmissionFile.user_id == user.id,
            SubmissionFile.submission_id.is_(None),
        )
    )
    if res.rowcount == 0:
        db.rollback()
        refreshed = db.get(SubmissionFile, file_id)
        if refreshed and refreshed.user_id == user.id and refreshed.submission_id is not None:
            raise HTTPException(
                status_code=409,
                detail={"ok": False, "error": "LOCKED_FILE", "message": "已随正式呈卷封存的附件不可删除。"},
            )
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "附件不存在。"})
    db.commit()
    storage.delete_file(storage_key)
    return {"ok": True}
