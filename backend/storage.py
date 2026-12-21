"""Pluggable file storage abstraction: LocalDiskStorage (default) + AliyunOssStorage skeleton."""
from __future__ import annotations

import hashlib
import os
import re
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO, Optional

from backend.config import Settings

SAFE_EXT_RE = re.compile(r"^[a-z0-9]{1,10}$")

ALLOWED_EXTENSIONS = {
    "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "csv", "txt", "md",
    "png", "jpg", "jpeg", "webp", "gif", "svg",
    "mp3", "wav", "m4a", "ogg", "webm", "aac", "flac", "mp4",
    "xmind", "mm", "zip",
}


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

    def put_file(self, data: bytes, original_name: str, namespace: str = "uploads") -> StoredObject:
        ext = Path(original_name).suffix.lower().lstrip(".")
        if not SAFE_EXT_RE.match(ext):
            ext = "bin"
        clean_ns = re.sub(r"[^a-zA-Z0-9_-]", "", namespace) or "uploads"
        uid = uuid.uuid4().hex
        storage_key = f"{clean_ns}/{uid[:2]}/{uid}.{ext}"
        dest = self._safe_path(storage_key)
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(dest.suffix + ".tmp")
        digest = hashlib.sha256(data).hexdigest()
        with tmp.open("wb") as fp:
            fp.write(data)
        os.replace(tmp, dest)
        return StoredObject(storage_key=storage_key, size_bytes=len(data), sha256=digest)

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
