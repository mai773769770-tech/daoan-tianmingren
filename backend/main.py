"""FastAPI entrypoint for Daoan Tianmingren Phase-1 Fullstack Backend.

Features:
- Mounts all API routers under both /api/* and /daoan/api/* (configurable via API_PREFIXES)
  so local dev and Aliyun /daoan/ subpath work identically without touching / or /api/ on prod.
- Optional built-in static file server with HTTP Range (206) PDF support and strict dotfile/backend blocking
  for local all-in-one preview & E2E verification (disabled via SERVE_STATIC=false behind Nginx).
"""
from __future__ import annotations

import mimetypes
import re
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional
from urllib.parse import unquote

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse

from backend.ai_service import AiConfigCache
from backend.config import ROOT_DIR, Settings, get_settings
from backend.database import create_db_engine, create_session_factory, init_db
from backend.routers import ai, ai_settings, assessments, auth, files, progress, students_admin, submissions
from backend.seed import seed_defaults
from backend.storage import build_storage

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


def _build_api_router() -> APIRouter:
    api = APIRouter()

    @api.get("/health", tags=["system"])
    def health():
        return {"ok": True, "service": "daoan-api", "version": "1.0.0"}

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
    engine = create_db_engine(settings)
    session_factory = create_session_factory(engine)
    storage = build_storage(settings)
    ai_cache = AiConfigCache()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db(engine)
        if settings.auto_seed:
            with session_factory() as db:
                seed_defaults(db, settings)
        yield
        engine.dispose()

    app = FastAPI(
        title="道安天命人 · 第一阶段全栈后端 API",
        version="1.0.0",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = session_factory
    app.state.storage = storage
    app.state.ai_cache = ai_cache

    @app.exception_handler(HTTPException)
    async def _http_exc_handler(_request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict):
            return JSONResponse(status_code=exc.status_code, content=exc.detail)
        return JSONResponse(status_code=exc.status_code, content={"ok": False, "error": "HTTP_ERROR", "message": str(exc.detail)})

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
