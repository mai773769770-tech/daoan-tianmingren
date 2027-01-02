"""FastAPI entrypoint for Daoan Tianmingren Phase-1 Fullstack Backend.

Features:
- Mounts all API routers under both /api/* and /daoan/api/* (configurable via API_PREFIXES)
  so local dev and Aliyun /daoan/ subpath work identically without touching / or /api/ on prod.
- Real /health probe checking DB connectivity (SELECT 1), upload directory writability, and rubric files.
- Sanitizes sensitive fields (password, api_key, etc.) in validation error responses.
- Optional built-in static file server with HTTP Range (206) PDF support and strict dotfile/backend blocking
  for local all-in-one preview & E2E verification (disabled via SERVE_STATIC=false behind Nginx).
"""
from __future__ import annotations

import asyncio
import math
import mimetypes
import os
import re
import uuid
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Any, Optional
from urllib.parse import unquote

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse
from sqlalchemy import text

from backend.ai_service import AiConfigCache
from backend.config import ROOT_DIR, Settings, get_settings, validate_settings
from backend.database import create_db_engine, create_session_factory, init_db
from backend.evidence_builder import check_evidence_reference_data
from backend.routers import ai, ai_settings, assessments, auth, files, progress, students_admin, submissions
from backend.seed import ensure_ai_setting_row, seed_defaults
from backend.storage import LocalDiskStorage, build_storage

EXTRA_MIME_TYPES = {
    ".pdf": "application/pdf",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".xls": "application/vnd.ms-excel",
}
for _ext, _mime in EXTRA_MIME_TYPES.items():
    mimetypes.add_type(_mime, _ext)

RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")
BLOCKED_TOP_DIRS = {"backend", ".git", "output", "dist-demo"}
SENSITIVE_FIELDS = {"password", "old_password", "new_password", "api_key", "token", "secret", "authorization"}
DEFAULT_API_MAX_BODY_BYTES = 16 * 1024 * 1024  # 16 MiB cap for all non-upload API routes
UPLOAD_MULTIPART_OVERHEAD_BYTES = 10 * 1024 * 1024  # 10 MiB multipart framing headroom above max_upload_bytes


class _BodyTooLargeError(Exception):
    def __init__(self, limit_bytes: int) -> None:
        super().__init__("Request body exceeded limit")
        self.limit_bytes = limit_bytes


class ApiBodySizeLimitMiddleware:
    """Pure ASGI streaming body size guard (zero request buffering).

    - Allows attachment upload endpoints (/api/files/upload, /daoan/api/files/upload) up to
      max_upload_bytes + multipart overhead (file endpoint itself enforces exact max_upload_bytes).
    - Enforces compact streaming byte limit (16 MiB) on all other API routes via both
      Content-Length pre-check and cumulative chunk counting.
    """

    def __init__(
        self,
        app: Any,
        *,
        api_prefixes: tuple[str, ...],
        upload_limit_bytes: int,
        default_limit_bytes: int = DEFAULT_API_MAX_BODY_BYTES,
    ) -> None:
        self.app = app
        self.api_prefixes = tuple(p.rstrip("/") for p in api_prefixes if p)
        self.upload_paths = {f"{p}/files/upload" for p in self.api_prefixes}
        self.upload_limit_bytes = int(upload_limit_bytes)
        self.default_limit_bytes = int(default_limit_bytes)

    def _limit_for_path(self, path: str) -> Optional[int]:
        if path in self.upload_paths:
            return self.upload_limit_bytes
        for pref in self.api_prefixes:
            if path == pref or path.startswith(pref + "/"):
                return self.default_limit_bytes
        return None

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path") or ""
        limit = self._limit_for_path(path)
        if limit is None:
            await self.app(scope, receive, send)
            return

        # 1. Fast pre-check on Content-Length header when provided
        for k, v in scope.get("headers") or ():
            if k.lower() == b"content-length":
                try:
                    if int(v.decode("ascii").strip()) > limit:
                        await self._send_413(send, limit)
                        return
                except ValueError:
                    pass
                break

        # 2. Streaming chunk accumulator (catches chunked transfer & spoofed Content-Length).
        # If downstream (FastAPI body parser or manual request.json() handler like ai.py) catches
        # _BodyTooLargeError and tries to emit a 400 response, guarded_send suppresses it so the
        # middleware deterministically responds with 413 PAYLOAD_TOO_LARGE.
        received_bytes = 0
        exceeded = False
        response_started = False

        async def _guarded_receive() -> dict:
            nonlocal received_bytes, exceeded
            msg = await receive()
            if msg.get("type") == "http.request":
                body = msg.get("body") or b""
                received_bytes += len(body)
                if received_bytes > limit:
                    exceeded = True
                    raise _BodyTooLargeError(limit)
            return msg

        async def _tracked_send(message: dict) -> None:
            nonlocal response_started
            if exceeded:
                return
            if message.get("type") == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, _guarded_receive, _tracked_send)
        except _BodyTooLargeError:
            exceeded = True

        if exceeded and not response_started:
            await self._send_413(send, limit)

    @staticmethod
    async def _send_413(send: Any, limit_bytes: int) -> None:
        limit_mb = max(1, limit_bytes // (1024 * 1024))
        resp = JSONResponse(
            status_code=413,
            content={
                "ok": False,
                "error": "PAYLOAD_TOO_LARGE",
                "message": f"请求体超过允许上限（{limit_mb} MB）。",
            },
        )
        await resp({"type": "http"}, None, send)


def _json_safe_value(val: Any, depth: int = 0) -> Any:
    if depth > 6:
        return str(val)[:120]
    if val is None or isinstance(val, bool) or isinstance(val, int):
        return val
    if isinstance(val, float):
        return val if math.isfinite(val) else str(val)
    if isinstance(val, str):
        return val[:120]
    if isinstance(val, (list, tuple)):
        return [_json_safe_value(x, depth + 1) for x in val[:20]]
    if isinstance(val, dict):
        return {str(k)[:64]: _json_safe_value(v, depth + 1) for k, v in list(val.items())[:20]}
    return str(val)[:120]


def _sanitize_validation_errors(errors: Any) -> list:
    cleaned = []
    for err in errors or []:
        if not isinstance(err, dict):
            continue
        loc = err.get("loc") or ()
        loc_strs = [str(x).lower() for x in loc]
        is_sensitive = any(any(s in part for s in SENSITIVE_FIELDS) for part in loc_strs)
        entry = {
            "loc": [_json_safe_value(part) for part in loc],
            "msg": str(err.get("msg") or "参数校验失败"),
            "type": str(err.get("type") or "value_error"),
        }
        if not is_sensitive and "input" in err:
            raw_in = err.get("input")
            if isinstance(raw_in, (str, int, float, bool)) or raw_in is None:
                entry["input"] = _json_safe_value(raw_in)
        cleaned.append(entry)
    return cleaned


def _check_health(app: FastAPI) -> tuple[bool, dict]:
    settings: Settings = app.state.settings
    checks = {"db": "ok", "storage": "ok", "rubric": "ok", "evidenceData": "ok"}
    ok = True

    # 1. Database connectivity
    try:
        with app.state.session_factory() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        checks["db"] = "error"
        ok = False

    # 2. Storage writability (local disk)
    try:
        storage = app.state.storage
        if isinstance(storage, LocalDiskStorage):
            probe = storage.root_dir / f".health-{uuid.uuid4().hex[:10]}.tmp"
            probe.write_bytes(b"ok")
            probe.unlink(missing_ok=True)
    except Exception:
        checks["storage"] = "error"
        ok = False

    # 3. Core pedagogy / rubric files present
    required_files = (
        ROOT_DIR / "docs" / "assessment-rubric.json",
        ROOT_DIR / "platform-v2" / "gate-quiz-bank.js",
        ROOT_DIR / "platform-v2" / "qualification-data.js",
    )
    if not all(p.is_file() for p in required_files):
        checks["rubric"] = "error"
        ok = False

    # 4. Authoritative evidence reference datasets (Ch1 43 countries, Ch5 Table 13 YoY, Ch6 8 cards + 14 questions)
    try:
        ev_probe = check_evidence_reference_data()
        if not ev_probe.get("ok"):
            checks["evidenceData"] = "error"
            ok = False
    except Exception:
        ev_probe = {"ok": False, "ch1Countries": 0, "ch5Yoy": 0, "ch5Tables": 0, "ch6Cards": 0, "ch6Questions": 0}
        checks["evidenceData"] = "error"
        ok = False

    return ok, {
        "ok": ok,
        "service": "daoan-api",
        "version": "1.1.0",
        "appEnv": settings.app_env,
        "demoMode": settings.demo_mode,
        "maxUploadMb": settings.max_upload_bytes // (1024 * 1024),
        "checks": checks,
        "evidenceDataCounts": ev_probe,
    }


def _build_api_router() -> APIRouter:
    api = APIRouter()

    @api.get("/health", tags=["system"])
    def health(request: Request):
        ok, payload = _check_health(request.app)
        if not ok:
            return JSONResponse(status_code=503, content=payload)
        return payload

    api.include_router(auth.router)
    api.include_router(students_admin.router)
    api.include_router(progress.router)
    api.include_router(files.router)
    api.include_router(submissions.router)
    api.include_router(assessments.router)
    api.include_router(ai.router)
    api.include_router(ai_settings.router)
    return api


def _is_blocked_static_path(rel_path: str) -> bool:
    clean = unquote(rel_path or "").lstrip("/")
    parts = [p for p in clean.split("/") if p]
    if not parts:
        return False
    if parts[0] in BLOCKED_TOP_DIRS:
        return True
    for seg in parts:
        if seg.startswith(".") or seg == "..":
            return True
    return False


def _serve_static_file(request: Request, rel_path: str) -> Response:
    if _is_blocked_static_path(rel_path):
        return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND"})

    raw_clean = unquote(rel_path or "").lstrip("/")
    qs = f"?{request.url.query}" if request.url.query else ""
    is_daoan_prefix = raw_clean == "daoan" or raw_clean.startswith("daoan/")
    prefix = "/daoan" if is_daoan_prefix else ""

    if raw_clean in ("", "daoan", "daoan/"):
        return RedirectResponse(url=f"{prefix}/platform-v2/index.html{qs}", status_code=302)

    clean = raw_clean[len("daoan/"):] if raw_clean.startswith("daoan/") else raw_clean
    if clean in ("platform-v2", "platform-v2/"):
        return RedirectResponse(url=f"{prefix}/platform-v2/index.html{qs}", status_code=302)
    if clean in ("index.html", "student-login.html", "teacher-login.html", "student.html", "teacher.html"):
        return RedirectResponse(url=f"{prefix}/platform-v2/{clean}{qs}", status_code=302)

    target = ROOT_DIR / clean

    try:
        resolved = target.resolve()
        root_resolved = ROOT_DIR.resolve()
        if resolved != root_resolved and root_resolved not in resolved.parents:
            return JSONResponse(status_code=403, content={"ok": False, "error": "FORBIDDEN"})
    except OSError:
        return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND"})

    if resolved.is_dir():
        for idx in ("index.html", "index.htm"):
            cand = resolved / idx
            if cand.is_file():
                resolved = cand
                break
        else:
            return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND"})

    if not resolved.is_file():
        return JSONResponse(status_code=404, content={"ok": False, "error": "NOT_FOUND"})

    ext = resolved.suffix.lower()
    ctype = EXTRA_MIME_TYPES.get(ext) or mimetypes.guess_type(str(resolved))[0] or "application/octet-stream"
    file_size = resolved.stat().st_size
    headers = {"Accept-Ranges": "bytes"}
    if ext in (".html", ".js", ".css", ".json"):
        headers["Cache-Control"] = "no-cache"

    range_header = request.headers.get("range")
    if range_header and file_size > 0:
        m = RANGE_RE.match(range_header.strip())
        if m:
            start_s, end_s = m.group(1), m.group(2)
            if start_s == "" and end_s == "":
                return Response(status_code=416, headers={"Content-Range": f"bytes */{file_size}"})
            if start_s == "":
                suffix = int(end_s)
                if suffix <= 0:
                    return Response(status_code=416, headers={"Content-Range": f"bytes */{file_size}"})
                start = max(0, file_size - suffix)
                end = file_size - 1
            else:
                start = int(start_s)
                end = int(end_s) if end_s else file_size - 1
            if start >= file_size or start > end:
                return Response(status_code=416, headers={"Content-Range": f"bytes */{file_size}"})
            end = min(end, file_size - 1)
            length = end - start + 1

            def _iter_range(path: Path, offset: int, count: int):
                with path.open("rb") as fp:
                    fp.seek(offset)
                    rem = count
                    while rem > 0:
                        chunk = fp.read(min(65536, rem))
                        if not chunk:
                            break
                        rem -= len(chunk)
                        yield chunk

            headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"
            headers["Content-Length"] = str(length)
            return StreamingResponse(_iter_range(resolved, start, length), status_code=206, media_type=ctype, headers=headers)

    return FileResponse(path=str(resolved), media_type=ctype, headers=headers)


def create_app(custom_settings: Optional[Settings] = None) -> FastAPI:
    settings = custom_settings or get_settings()
    validate_settings(settings)

    engine = create_db_engine(settings)
    session_factory = create_session_factory(engine)
    storage = build_storage(settings)
    ai_cache = AiConfigCache()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if not settings.skip_startup_migrations:
            init_db(engine)
        if isinstance(storage, LocalDiskStorage):
            storage.cleanup_stale_tmp_files(max_age_seconds=24 * 3600)
        submissions.cleanup_stale_zip_temp_files(max_age_seconds=3600)
        with session_factory() as db:
            if settings.auto_seed and not settings.is_production and settings.demo_mode:
                seed_defaults(db, settings)
            else:
                ensure_ai_setting_row(db, settings)
        recovery_task: Optional[asyncio.Task] = None
        if os.environ.get("DAOAN_DISABLE_AI_RECOVERY_LOOP", "").lower() not in ("1", "true", "yes"):
            recovery_task = asyncio.create_task(
                ai.ai_eval_recovery_loop(
                    session_factory=session_factory,
                    settings=settings,
                    ai_cache=ai_cache,
                    storage=storage,
                )
            )
        try:
            yield
        finally:
            if recovery_task is not None:
                recovery_task.cancel()
                with suppress(asyncio.CancelledError):
                    await recovery_task
            engine.dispose()

    app = FastAPI(
        title="道安天命人 · 第一阶段全栈后端 API",
        version="1.1.0",
        docs_url="/api/docs" if not settings.is_production else None,
        openapi_url="/api/openapi.json" if not settings.is_production else None,
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = session_factory
    app.state.storage = storage
    app.state.ai_cache = ai_cache
    app.state.login_rate_limiter = auth.LoginRateLimiter(
        max_attempts=settings.login_rate_limit_max,
        window_seconds=settings.login_rate_limit_window_seconds,
    )

    @app.exception_handler(HTTPException)
    async def _http_exc_handler(_request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict):
            return JSONResponse(status_code=exc.status_code, content=exc.detail, headers=exc.headers)
        return JSONResponse(
            status_code=exc.status_code,
            content={"ok": False, "error": "HTTP_ERROR", "message": str(exc.detail)},
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_exc_handler(_request: Request, exc: RequestValidationError):
        return JSONResponse(
            status_code=422,
            content={
                "ok": False,
                "error": "VALIDATION_ERROR",
                "message": "请求参数校验失败，请检查输入格式与长度。",
                "details": _sanitize_validation_errors(exc.errors()),
            },
        )

    app.add_middleware(
        ApiBodySizeLimitMiddleware,
        api_prefixes=settings.api_prefixes,
        upload_limit_bytes=settings.max_upload_bytes + UPLOAD_MULTIPART_OVERHEAD_BYTES,
        default_limit_bytes=DEFAULT_API_MAX_BODY_BYTES,
    )

    # Mount unified API router on every configured prefix (default: /api and /daoan/api)
    api_router = _build_api_router()
    for prefix in settings.api_prefixes:
        app.include_router(api_router, prefix=prefix)

    if settings.serve_static:
        @app.get("/", include_in_schema=False)
        def serve_root(request: Request):
            return _serve_static_file(request, "")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_any_static(full_path: str, request: Request):
            return _serve_static_file(request, full_path)

    return app


app = create_app()


if __name__ == "__main__":
    import argparse
    import uvicorn

    parser = argparse.ArgumentParser(description="Run Daoan Tianmingren FastAPI server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8910)
    args = parser.parse_args()
    uvicorn.run("backend.main:app", host=args.host, port=args.port, workers=1, log_level="info")
