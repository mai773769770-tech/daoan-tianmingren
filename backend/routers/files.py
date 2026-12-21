"""File upload and role-authenticated download endpoints (50MB max, LocalDiskStorage / OSS-ready)."""
from __future__ import annotations

import mimetypes
import uuid
from typing import Dict
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session

from backend.config import Settings
from backend.deps import get_app_settings, get_current_user, get_db, get_storage, require_roles
from backend.models import SubmissionFile, User
from backend.storage import LocalDiskStorage, StorageBackend, validate_upload_extension

router = APIRouter(prefix="/files", tags=["files"])


def serialize_file(f: SubmissionFile, api_prefix: str = "/api") -> Dict:
    return {
        "id": f.id,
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


@router.post("/upload")
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    chapter_id: int = Form(...),
    kind: str = Form("attachment"),
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
    settings: Settings = Depends(get_app_settings),
):
    if chapter_id not in range(1, 7):
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_CHAPTER", "message": "无效卷次。"})
    original_name = (file.filename or "").strip()
    if not original_name:
        raise HTTPException(status_code=400, detail={"ok": False, "error": "EMPTY_FILENAME", "message": "文件名不能为空。"})
    try:
        validate_upload_extension(original_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"ok": False, "error": "INVALID_FILE_TYPE", "message": str(exc)})

    chunks = []
    total = 0
    limit = settings.max_upload_bytes
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise HTTPException(
                status_code=413,
                detail={"ok": False, "error": "FILE_TOO_LARGE", "message": f"单个文件不能超过 {limit // (1024 * 1024)} MB。"},
            )
        chunks.append(chunk)

    if total == 0:
        raise HTTPException(status_code=400, detail={"ok": False, "error": "EMPTY_FILE", "message": "不能上传空文件。"})

    raw_bytes = b"".join(chunks)
    stored = storage.put_file(raw_bytes, original_name, namespace=f"ch{chapter_id}")
    mime_type = (file.content_type or mimetypes.guess_type(original_name)[0] or "application/octet-stream").split(";")[0]

    rec = SubmissionFile(
        id="file_" + uuid.uuid4().hex[:20],
        user_id=user.id,
        submission_id=None,
        chapter_id=chapter_id,
        kind=(kind or "attachment").strip()[:32],
        original_name=original_name[:255],
        storage_key=stored.storage_key,
        mime_type=mime_type[:128],
        size_bytes=stored.size_bytes,
        sha256=stored.sha256,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    prefix = _detect_api_prefix(request)
    return {"ok": True, "file": serialize_file(rec, prefix)}


@router.get("/{file_id}/download")
def download_file(
    file_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
):
    rec = db.get(SubmissionFile, file_id)
    if not rec:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "NOT_FOUND", "message": "附件不存在。"})

    # Authorization: students may only download their own files; teacher & industry may download all students' files
    if user.role == "student" and rec.user_id != user.id:
        raise HTTPException(
            status_code=403,
            detail={"ok": False, "error": "FORBIDDEN", "message": "学生仅可下载本人上传的附件。"},
        )

    if not storage.exists(rec.storage_key):
        raise HTTPException(status_code=404, detail={"ok": False, "error": "FILE_MISSING", "message": "存储文件已丢失。"})

    encoded_name = quote(rec.original_name)
    disposition = f"inline; filename*=UTF-8''{encoded_name}" if rec.mime_type.startswith(("image/", "audio/", "application/pdf")) else f"attachment; filename*=UTF-8''{encoded_name}"
    headers = {
        "Content-Disposition": disposition,
        "X-Content-Type-Options": "nosniff",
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
    storage.delete_file(rec.storage_key)
    db.delete(rec)
    db.commit()
    return {"ok": True}
