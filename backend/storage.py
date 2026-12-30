"""Pluggable file storage abstraction with streaming writes, magic-byte validation, and XSS protection."""
from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import re
import threading
import time
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import AsyncIterator, BinaryIO, Optional

from backend.config import Settings

logger = logging.getLogger(__name__)

SAFE_EXT_RE = re.compile(r"^[a-z0-9]{1,10}$")

# SVG is intentionally EXCLUDED to eliminate same-origin active-content XSS.
ALLOWED_EXTENSIONS = {
    "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "csv", "txt", "md",
    "png", "jpg", "jpeg", "webp", "gif",
    "mp3", "wav", "m4a", "ogg", "webm", "aac", "flac", "mp4",
    "xmind", "mm", "zip",
}

SAFE_INLINE_IMAGE_MIMES = {
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
}

CANONICAL_MIME_BY_EXT = {
    "pdf": "application/pdf",
    "doc": "application/msword",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "ppt": "application/vnd.ms-powerpoint",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "xls": "application/vnd.ms-excel",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "csv": "text/csv; charset=utf-8",
    "txt": "text/plain; charset=utf-8",
    "md": "text/markdown; charset=utf-8",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "mp3": "audio/mpeg",
    "wav": "audio/wav",
    "m4a": "audio/mp4",
    "ogg": "audio/ogg",
    "webm": "audio/webm",
    "aac": "audio/aac",
    "flac": "audio/flac",
    "mp4": "video/mp4",
    "xmind": "application/octet-stream",
    "mm": "application/xml",
    "zip": "application/zip",
}


class UploadTooLargeError(ValueError):
    """Raised while streaming when upload exceeds configured max_upload_bytes."""


class InvalidMagicError(ValueError):
    """Raised when file header magic bytes do not match its declared extension."""


def verify_magic_bytes(ext: str, header: bytes) -> None:
    """Validate real file signature against declared extension to block disguised executables/HTML/SVG."""
    if not header:
        raise InvalidMagicError("文件内容为空。")
    ext = ext.lower().lstrip(".")
    stripped_l = header.lstrip()

    # Block HTML/SVG/script payloads disguised under any non-text extension (and SVG/HTML everywhere)
    low_head = stripped_l[:512].lower()
    if low_head.startswith((b"<!doctype html", b"<html", b"<svg", b"<script")):
        raise InvalidMagicError("安全策略拦截：禁止上传 HTML/SVG 主动脚本内容。")

    if ext == "png":
        if not header.startswith(b"\x89PNG\r\n\x1a\n"):
            raise InvalidMagicError("PNG 文件头校验失败，请上传真实 PNG 图片。")
    elif ext in ("jpg", "jpeg"):
        if not header.startswith(b"\xff\xd8\xff"):
            raise InvalidMagicError("JPEG 文件头校验失败，请上传真实 JPG/JPEG 图片。")
    elif ext == "webp":
        if not (len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP"):
            raise InvalidMagicError("WebP 文件头校验失败，请上传真实 WebP 图片。")
    elif ext == "gif":
        if not header.startswith((b"GIF87a", b"GIF89a")):
            raise InvalidMagicError("GIF 文件头校验失败。")
    elif ext == "pdf":
        if not stripped_l.startswith(b"%PDF-"):
            raise InvalidMagicError("PDF 文件头校验失败，请上传真实 PDF 文件。")
    elif ext in ("docx", "pptx", "xlsx", "xmind", "zip"):
        if not header.startswith((b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")):
            raise InvalidMagicError(f".{ext} 文件格式校验失败（应为有效的 ZIP/OOXML 容器）。")
    elif ext in ("doc", "ppt", "xls"):
        # Classic OLE2 Compound Document OR OOXML ZIP (some modern tools save .doc/.xls with zip or rtf)
        if not (
            header.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")
            or header.startswith(b"PK\x03\x04")
            or (ext == "doc" and header.startswith(b"{\\rtf"))
        ):
            raise InvalidMagicError(f".{ext} 文件头校验失败，请上传真实 Office 文档。")
    elif ext == "mp3":
        if not (
            header.startswith(b"ID3")
            or (len(header) >= 2 and header[0] == 0xFF and (header[1] & 0xE0) == 0xE0)
        ):
            raise InvalidMagicError("MP3 音频文件头校验失败。")
    elif ext == "wav":
        if not (len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WAVE"):
            raise InvalidMagicError("WAV 音频文件头校验失败。")
    elif ext == "ogg":
        if not header.startswith(b"OggS"):
            raise InvalidMagicError("OGG 音频文件头校验失败。")
    elif ext == "flac":
        if not header.startswith(b"fLaC"):
            raise InvalidMagicError("FLAC 音频文件头校验失败。")
    elif ext in ("m4a", "mp4"):
        if not (len(header) >= 8 and header[4:8] == b"ftyp"):
            raise InvalidMagicError(f".{ext} 音视频文件头校验失败。")
    elif ext == "webm":
        if not header.startswith(b"\x1a\x45\xdf\xa3"):
            raise InvalidMagicError("WebM 媒体文件头校验失败。")
    elif ext == "aac":
        if not (
            (len(header) >= 2 and header[0] == 0xFF and (header[1] & 0xF0) == 0xF0)
            or (len(header) >= 8 and header[4:8] == b"ftyp")
            or header.startswith(b"ID3")
        ):
            raise InvalidMagicError("AAC 音频文件头校验失败。")
    elif ext in ("txt", "md", "csv", "mm"):
        if b"\x00" in header[:2048]:
            raise InvalidMagicError(f".{ext} 包含二进制空字节，不是有效文本文件。")
        if ext == "mm" and not stripped_l.startswith((b"<map", b"<?xml")):
            raise InvalidMagicError(".mm 思维导图文件头校验失败。")


@dataclass(frozen=True)
class StoredObject:
    storage_key: str
    size_bytes: int
    sha256: str


class StorageBackend(ABC):
    @abstractmethod
    def put_file(self, data: bytes, original_name: str, namespace: str = "uploads") -> StoredObject:
        """Store raw bytes and return storage metadata."""

    @abstractmethod
    async def put_stream(
        self,
        chunks: AsyncIterator[bytes],
        original_name: str,
        *,
        namespace: str = "uploads",
        max_bytes: int,
        ext: str,
    ) -> StoredObject:
        """Stream chunks directly to disk with bounded memory, SHA256, max_bytes, and magic-byte verification."""

    @abstractmethod
    def open_file(self, storage_key: str) -> BinaryIO:
        """Open stored file for binary reading."""

    @abstractmethod
    def delete_file(self, storage_key: str) -> bool:
        """Delete stored file if it exists."""

    @abstractmethod
    def exists(self, storage_key: str) -> bool:
        """Check whether storage_key exists."""


class LocalDiskStorage(StorageBackend):
    """Stores uploaded files under a dedicated directory (e.g. /var/data/daoan-uploads/) using UUID keys."""

    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir.resolve()
        self.root_dir.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, storage_key: str) -> Path:
        if not storage_key or storage_key.startswith("/") or ".." in Path(storage_key).parts:
            raise ValueError("Invalid storage key")
        target = (self.root_dir / storage_key).resolve()
        if target != self.root_dir and self.root_dir not in target.parents:
            raise ValueError("Storage path traversal blocked")
        return target

    def _allocate_key(self, original_name: str, namespace: str) -> tuple[str, Path, Path]:
        ext = Path(original_name).suffix.lower().lstrip(".")
        if not SAFE_EXT_RE.match(ext):
            ext = "bin"
        clean_ns = re.sub(r"[^a-zA-Z0-9_-]", "", namespace) or "uploads"
        uid = uuid.uuid4().hex
        storage_key = f"{clean_ns}/{uid[:2]}/{uid}.{ext}"
        dest = self._safe_path(storage_key)
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(dest.suffix + ".tmp")
        return storage_key, dest, tmp

    def put_file(self, data: bytes, original_name: str, namespace: str = "uploads") -> StoredObject:
        storage_key, dest, tmp = self._allocate_key(original_name, namespace)
        digest = hashlib.sha256(data).hexdigest()
        try:
            with tmp.open("wb") as fp:
                fp.write(data)
            os.replace(tmp, dest)
        except BaseException:
            try:
                tmp.unlink(missing_ok=True)
            except OSError:
                pass
            raise
        return StoredObject(storage_key=storage_key, size_bytes=len(data), sha256=digest)

    async def put_stream(
        self,
        chunks: AsyncIterator[bytes],
        original_name: str,
        *,
        namespace: str = "uploads",
        max_bytes: int,
        ext: str,
    ) -> StoredObject:
        storage_key, dest, tmp = await asyncio.to_thread(self._allocate_key, original_name, namespace)
        hasher = hashlib.sha256()
        total = 0
        header_buf = bytearray()
        magic_checked = False

        state_lock = threading.Lock()
        state: dict[str, object] = {"fp": None, "renamed": False, "cancelled": False, "in_flight": False}

        def _cleanup_files_sync() -> None:
            with state_lock:
                handle = state["fp"]
                state["fp"] = None
                was_renamed = bool(state["renamed"])
            if handle is not None:
                try:
                    handle.close()
                except BaseException:
                    pass
            try:
                tmp.unlink(missing_ok=True)
            except OSError as exc:
                logger.warning("Failed to remove temporary upload file %s: %s", tmp, exc)
            if was_renamed:
                try:
                    dest.unlink(missing_ok=True)
                except OSError as exc:
                    logger.warning("Failed to remove cancelled upload dest file %s: %s", dest, exc)

        async def _run_tracked(fn, *args):
            def _wrapped():
                with state_lock:
                    if state["cancelled"]:
                        return None
                    state["in_flight"] = True
                try:
                    return fn(*args)
                finally:
                    with state_lock:
                        state["in_flight"] = False
                        cancelled_now = bool(state["cancelled"])
                    if cancelled_now:
                        _cleanup_files_sync()

            return await asyncio.to_thread(_wrapped)

        def _open_tmp():
            with state_lock:
                if state["cancelled"]:
                    return None
            handle = tmp.open("wb")
            with state_lock:
                if state["cancelled"]:
                    try:
                        handle.close()
                    except BaseException:
                        pass
                    try:
                        tmp.unlink(missing_ok=True)
                    except OSError:
                        pass
                    return None
                state["fp"] = handle
            return handle

        def _write_chunk(data: bytes):
            with state_lock:
                if state["cancelled"]:
                    return
                handle = state["fp"]
            if handle is not None:
                handle.write(data)

        def _close_tmp():
            with state_lock:
                handle = state["fp"]
                state["fp"] = None
            if handle is not None:
                handle.close()

        def _rename_tmp():
            with state_lock:
                if state["cancelled"]:
                    return False
            os.replace(tmp, dest)
            with state_lock:
                state["renamed"] = True
            return True

        try:
            await _run_tracked(_open_tmp)
            async for chunk in chunks:
                if not chunk:
                    continue
                total += len(chunk)
                if total > max_bytes:
                    raise UploadTooLargeError(f"单个文件不能超过 {max_bytes // (1024 * 1024)} MB。")
                if len(header_buf) < 4096:
                    need = 4096 - len(header_buf)
                    header_buf.extend(chunk[:need])
                    if len(header_buf) >= 32 and not magic_checked:
                        verify_magic_bytes(ext, bytes(header_buf))
                        magic_checked = True
                hasher.update(chunk)
                await _run_tracked(_write_chunk, chunk)
            await _run_tracked(_close_tmp)
            if total == 0:
                raise ValueError("不能上传空文件。")
            if not magic_checked:
                verify_magic_bytes(ext, bytes(header_buf))
            await _run_tracked(_rename_tmp)
            return StoredObject(storage_key=storage_key, size_bytes=total, sha256=hasher.hexdigest())
        except BaseException:
            # Never block the event loop waiting on an in-flight disk thread:
            # if a worker thread is currently executing open/write/close/rename, its own finally:
            # block will perform cleanup immediately upon completion; otherwise clean up right here.
            with state_lock:
                state["cancelled"] = True
                busy = bool(state["in_flight"])
            if not busy:
                _cleanup_files_sync()
            raise

    def cleanup_stale_tmp_files(self, max_age_seconds: int = 86400) -> int:
        """Remove orphaned *.tmp staging files older than max_age_seconds."""
        cutoff = time.time() - max(0, int(max_age_seconds))
        removed = 0
        try:
            for candidate in self.root_dir.rglob("*.tmp"):
                try:
                    if not candidate.is_file():
                        continue
                    if candidate.stat().st_mtime <= cutoff:
                        candidate.unlink(missing_ok=True)
                        removed += 1
                except OSError:
                    continue
        except OSError as exc:
            logger.warning("Stale tmp sweep skipped under %s: %s", self.root_dir, exc)
        return removed

    def open_file(self, storage_key: str) -> BinaryIO:
        path = self._safe_path(storage_key)
        if not path.is_file():
            raise FileNotFoundError(storage_key)
        return path.open("rb")

    def resolve_path(self, storage_key: str) -> Path:
        path = self._safe_path(storage_key)
        if not path.is_file():
            raise FileNotFoundError(storage_key)
        return path

    def delete_file(self, storage_key: str) -> bool:
        path = self._safe_path(storage_key)
        if path.is_file():
            path.unlink()
            return True
        return False

    def exists(self, storage_key: str) -> bool:
        try:
            return self._safe_path(storage_key).is_file()
        except ValueError:
            return False


class AliyunOssStorage(StorageBackend):
    """Skeleton for future Aliyun OSS storage migration (set STORAGE_BACKEND=oss and install oss2)."""

    def __init__(self, endpoint: str, bucket: str, prefix: str = "daoan-uploads/") -> None:
        self.endpoint = endpoint
        self.bucket = bucket
        self.prefix = prefix.strip("/")

    def _not_configured(self) -> None:
        raise NotImplementedError(
            "AliyunOssStorage is reserved for Phase 2 OSS migration. "
            "Configure STORAGE_BACKEND=local with UPLOAD_DIR=/var/data/daoan-uploads/ for Phase 1."
        )

    def put_file(self, data: bytes, original_name: str, namespace: str = "uploads") -> StoredObject:
        self._not_configured()

    async def put_stream(
        self,
        chunks: AsyncIterator[bytes],
        original_name: str,
        *,
        namespace: str = "uploads",
        max_bytes: int,
        ext: str,
    ) -> StoredObject:
        self._not_configured()

    def open_file(self, storage_key: str) -> BinaryIO:
        self._not_configured()

    def delete_file(self, storage_key: str) -> bool:
        self._not_configured()

    def exists(self, storage_key: str) -> bool:
        self._not_configured()


def build_storage(settings: Settings) -> StorageBackend:
    if settings.storage_backend == "oss":
        return AliyunOssStorage(
            endpoint=settings.oss_endpoint,
            bucket=settings.oss_bucket,
            prefix=settings.oss_prefix,
        )
    return LocalDiskStorage(settings.upload_dir)


def validate_upload_extension(filename: str) -> str:
    ext = Path(filename or "").suffix.lower().lstrip(".")
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(f"不支持的文件类型：.{ext or 'unknown'}")
    return ext
