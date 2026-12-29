"""Application configuration for Daoan Tianmingren backend."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = Path(__file__).resolve().parent

DEV_DEFAULT_JWT_SECRET = "daoan-dev-jwt-secret-local-only-2026"
DEV_DEFAULT_AI_ENC_KEY = "daoan-dev-ai-enc-key-local-only-2026"

FORBIDDEN_SECRET_PATTERNS = (
    "change-me",
    "change_me",
    "changeme",
    "dev-secret",
    "dev_secret",
    "daoan-dev-",
    "example",
    "placeholder",
    "shuyuan2026",
    "default-secret",
)


def _parse_env_file(path: Path) -> Dict[str, str]:
    values: Dict[str, str] = {}
    if not path.is_file():
        return values
    try:
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line[len("export "):].strip()
            if "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
                val = val[1:-1].strip()
            if key:
                values[key] = val
    except OSError:
        pass
    return values


def _env_lookup(key: str, default: str = "") -> str:
    val = os.environ.get(key)
    if val is not None and val.strip():
        return val.strip()
    for candidate in (
        ROOT_DIR / ".env.local",
        ROOT_DIR / ".env",
        Path("/etc/daoan-api.env"),
        Path("/etc/daoan-ai.env"),
    ):
        parsed = _parse_env_file(candidate)
        if parsed.get(key):
            return parsed[key]
    return default


OFFICIAL_DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEFAULT_CHAT_MODEL = "deepseek-flash"
DEFAULT_EVAL_MODEL = "deepseek-flash"
DEPRECATED_OFFICIAL_DEEPSEEK_MODELS = frozenset({"deepseek-chat", "deepseek-reasoner"})


def normalize_ai_base_url(raw_url: Optional[str]) -> str:
    """Normalize an AI base URL (lowercase scheme/host, omit default :443, strip trailing slash)."""
    cleaned = str(raw_url or "").strip().rstrip("/")
    if not cleaned:
        return OFFICIAL_DEEPSEEK_BASE_URL
    parsed = urlparse(cleaned)
    if parsed.scheme and parsed.hostname:
        scheme = parsed.scheme.lower()
        host = parsed.hostname.lower().rstrip(".")
        try:
            port = parsed.port
        except ValueError:
            port = None
        netloc = host if (port is None or (scheme == "https" and port == 443)) else f"{host}:{port}"
        path = (parsed.path or "").rstrip("/")
        return f"{scheme}://{netloc}{path}"
    return cleaned


def is_official_deepseek_url(raw_url: Optional[str]) -> bool:
    return normalize_ai_base_url(raw_url) == OFFICIAL_DEEPSEEK_BASE_URL


def migrate_official_deepseek_model(
    base_url: Optional[str],
    model_name: Optional[str],
    fallback: str = DEFAULT_EVAL_MODEL,
) -> str:
    """Migrate discontinued official DeepSeek aliases to deepseek-flash while preserving custom gateway models."""
    cleaned = str(model_name or "").strip()
    if is_official_deepseek_url(base_url):
        if not cleaned or cleaned.lower() in DEPRECATED_OFFICIAL_DEEPSEEK_MODELS:
            return fallback
        return cleaned
    return cleaned or fallback


def load_env_deepseek_base_url() -> str:
    """Env fallback DeepSeek API key is strictly pinned to the official DeepSeek endpoint."""
    return OFFICIAL_DEEPSEEK_BASE_URL


def load_env_deepseek_key() -> str:
    """Fallback DeepSeek API key from .env.local, /etc/daoan-ai.env, /etc/daoan-api.env, or process env."""
    for candidate in (
        ROOT_DIR / ".env.local",
        Path("/etc/daoan-ai.env"),
        Path("/etc/daoan-api.env"),
    ):
        parsed = _parse_env_file(candidate)
        if parsed.get("DEEPSEEK_API_KEY"):
            return parsed["DEEPSEEK_API_KEY"]
    return os.environ.get("DEEPSEEK_API_KEY", "").strip()


def _is_weak_or_placeholder_secret(value: str) -> bool:
    raw = str(value or "").strip()
    if len(raw) < 32:
        return True
    lowered = raw.lower()
    for pat in FORBIDDEN_SECRET_PATTERNS:
        if pat in lowered:
            return True
    if len(set(raw)) < 8:
        return True
    return False


@dataclass(frozen=True)
class Settings:
    database_url: str
    app_jwt_secret: str
    ai_settings_encryption_key: str
    upload_dir: Path
    storage_backend: str
    max_upload_bytes: int
    cookie_name: str
    cookie_secure: str  # "auto" | "true" | "false"
    cookie_samesite: str
    session_ttl_seconds: int
    api_prefixes: List[str]
    serve_static: bool
    auto_seed: bool
    deepseek_default_base_url: str
    deepseek_default_chat_model: str
    deepseek_default_eval_model: str
    oss_endpoint: str
    oss_bucket: str
    oss_prefix: str
    app_env: str = "development"  # "development" | "demo" | "production"
    demo_mode: bool = True
    ai_allowed_hosts: List[str] = field(default_factory=lambda: ["api.deepseek.com"])
    login_rate_limit_max: int = 20
    login_rate_limit_window_seconds: int = 300
    register_rate_limit_ip_per_minute: int = 30
    register_rate_limit_ip_per_hour: int = 120
    register_rate_limit_account_per_10min: int = 5
    register_rate_limit_global_per_hour: int = 300
    allow_self_registration: bool = True
    cookie_path: str = "/"
    deepseek_env_base_url: str = "https://api.deepseek.com"
    skip_startup_migrations: bool = False
    allow_proxy_fake_ip: Optional[bool] = None
    ai_trust_env: Optional[bool] = None

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def proxy_fake_ip_allowed(self) -> bool:
        if self.is_production:
            return False
        if self.allow_proxy_fake_ip is not None:
            return bool(self.allow_proxy_fake_ip)
        return True

    @property
    def httpx_trust_env(self) -> bool:
        if self.is_production:
            return False
        if self.ai_trust_env is not None:
            return bool(self.ai_trust_env)
        return True

    @property
    def app_secret_key(self) -> str:
        """Backward-compatible alias for JWT signing secret."""
        return self.app_jwt_secret


def validate_settings(settings: Settings) -> None:
    """Enforce strict secret separation & strength in production mode."""
    if not settings.is_production:
        return
    if _is_weak_or_placeholder_secret(settings.app_jwt_secret):
        raise RuntimeError(
            "Production startup blocked: APP_JWT_SECRET must be set to a strong random value "
            "(>= 32 chars, no placeholder/default values)."
        )
    if _is_weak_or_placeholder_secret(settings.ai_settings_encryption_key):
        raise RuntimeError(
            "Production startup blocked: AI_SETTINGS_ENCRYPTION_KEY must be set to a strong random value "
            "(>= 32 chars, no placeholder/default values)."
        )
    if settings.app_jwt_secret == settings.ai_settings_encryption_key:
        raise RuntimeError(
            "Production startup blocked: APP_JWT_SECRET and AI_SETTINGS_ENCRYPTION_KEY must be distinct secrets."
        )


def get_settings() -> Settings:
    app_env = _env_lookup("APP_ENV", "development").lower()
    if app_env not in ("development", "demo", "production"):
        app_env = "development"
    is_prod = app_env == "production"

    default_db = f"sqlite:///{(BACKEND_DIR / 'data' / 'daoan.db').as_posix()}"
    db_url = _env_lookup("DATABASE_URL", default_db)
    if db_url.startswith("postgres://"):
        db_url = "postgresql+psycopg://" + db_url[len("postgres://"):]
    elif db_url.startswith("postgresql://") and "+psycopg" not in db_url:
        db_url = "postgresql+psycopg://" + db_url[len("postgresql://"):]

    if is_prod:
        jwt_secret = _env_lookup("APP_JWT_SECRET", "")
        ai_enc_key = _env_lookup("AI_SETTINGS_ENCRYPTION_KEY", "")
    else:
        jwt_secret = _env_lookup("APP_JWT_SECRET", "") or _env_lookup("APP_SECRET_KEY", DEV_DEFAULT_JWT_SECRET)
        ai_enc_key = _env_lookup("AI_SETTINGS_ENCRYPTION_KEY", DEV_DEFAULT_AI_ENC_KEY)

    upload_dir = Path(_env_lookup("UPLOAD_DIR", str(BACKEND_DIR / "data" / "uploads")))
    storage_backend = _env_lookup("STORAGE_BACKEND", "local").lower()
    max_upload_mb = int(_env_lookup("MAX_UPLOAD_MB", "200") or "200")
    cookie_secure = _env_lookup("COOKIE_SECURE", "auto").lower()
    if cookie_secure not in ("auto", "true", "false"):
        cookie_secure = "auto"

    raw_prefixes = _env_lookup("API_PREFIXES", "/api,/daoan/api")
    prefixes: List[str] = []
    for p in raw_prefixes.split(","):
        cleaned = "/" + p.strip().strip("/")
        if cleaned != "/" and cleaned not in prefixes:
            prefixes.append(cleaned)
    if not prefixes:
        prefixes = ["/api", "/daoan/api"]

    serve_static = _env_lookup("SERVE_STATIC", "true").lower() not in ("0", "false", "no")
    default_auto_seed = "false" if is_prod else "true"
    auto_seed = _env_lookup("AUTO_SEED", default_auto_seed).lower() not in ("0", "false", "no")

    if is_prod:
        demo_mode = False
    else:
        demo_mode = _env_lookup("DEMO_MODE", "true").lower() not in ("0", "false", "no")

    raw_hosts = _env_lookup("AI_ALLOWED_HOSTS", "api.deepseek.com")
    allowed_hosts: List[str] = []
    for h in raw_hosts.split(","):
        cleaned = h.strip().lower().rstrip(".")
        if cleaned and cleaned not in allowed_hosts:
            allowed_hosts.append(cleaned)
    if not allowed_hosts:
        allowed_hosts = ["api.deepseek.com"]

    rate_max = int(_env_lookup("LOGIN_RATE_LIMIT_MAX", "20") or "20")
    rate_window = int(_env_lookup("LOGIN_RATE_LIMIT_WINDOW_SECONDS", "300") or "300")
    reg_ip_min = int(_env_lookup("REGISTER_RATE_LIMIT_IP_PER_MINUTE", "30") or "30")
    reg_ip_hour = int(_env_lookup("REGISTER_RATE_LIMIT_IP_PER_HOUR", "120") or "120")
    reg_acc_10m = int(_env_lookup("REGISTER_RATE_LIMIT_ACCOUNT_PER_10MIN", "5") or "5")
    reg_global_hour = int(_env_lookup("REGISTER_RATE_LIMIT_GLOBAL_PER_HOUR", "300") or "300")
    allow_self_registration = _env_lookup("ALLOW_SELF_REGISTRATION", "true").lower() not in ("0", "false", "no")

    raw_cookie_path = _env_lookup("COOKIE_PATH", "/").strip() or "/"
    if not raw_cookie_path.startswith("/"):
        raw_cookie_path = "/" + raw_cookie_path
    if len(raw_cookie_path) > 1:
        raw_cookie_path = raw_cookie_path.rstrip("/")

    skip_startup_migrations = _env_lookup("SKIP_STARTUP_MIGRATIONS", "false").lower() in ("1", "true", "yes")
    env_base_url = load_env_deepseek_base_url()

    if is_prod:
        allow_proxy_fake_ip: Optional[bool] = False
        ai_trust_env: Optional[bool] = False
    else:
        raw_fake_ip = _env_lookup("ALLOW_PROXY_FAKE_IP", "").lower()
        if raw_fake_ip in ("1", "true", "yes"):
            allow_proxy_fake_ip = True
        elif raw_fake_ip in ("0", "false", "no"):
            allow_proxy_fake_ip = False
        else:
            allow_proxy_fake_ip = None

        raw_trust_env = _env_lookup("AI_TRUST_ENV", "").lower()
        if raw_trust_env in ("1", "true", "yes"):
            ai_trust_env = True
        elif raw_trust_env in ("0", "false", "no"):
            ai_trust_env = False
        else:
            ai_trust_env = None

    settings = Settings(
        database_url=db_url,
        app_jwt_secret=jwt_secret,
        ai_settings_encryption_key=ai_enc_key,
        upload_dir=upload_dir,
        storage_backend=storage_backend,
        max_upload_bytes=max_upload_mb * 1024 * 1024,
        cookie_name=_env_lookup("SESSION_COOKIE_NAME", "daoan_session"),
        cookie_secure=cookie_secure,
        cookie_samesite=_env_lookup("COOKIE_SAMESITE", "lax").lower(),
        session_ttl_seconds=int(_env_lookup("SESSION_TTL_SECONDS", str(7 * 24 * 3600))),
        api_prefixes=prefixes,
        serve_static=serve_static,
        auto_seed=auto_seed,
        deepseek_default_base_url=_env_lookup("DEEPSEEK_BASE_URL", "https://api.deepseek.com").rstrip("/"),
        deepseek_default_chat_model=_env_lookup("DEEPSEEK_CHAT_MODEL", DEFAULT_CHAT_MODEL),
        deepseek_default_eval_model=_env_lookup("DEEPSEEK_EVAL_MODEL", DEFAULT_EVAL_MODEL),
        oss_endpoint=_env_lookup("ALIYUN_OSS_ENDPOINT", ""),
        oss_bucket=_env_lookup("ALIYUN_OSS_BUCKET", ""),
        oss_prefix=_env_lookup("ALIYUN_OSS_PREFIX", "daoan-uploads/"),
        app_env=app_env,
        demo_mode=demo_mode,
        ai_allowed_hosts=allowed_hosts,
        login_rate_limit_max=max(1, rate_max),
        login_rate_limit_window_seconds=max(10, rate_window),
        register_rate_limit_ip_per_minute=max(1, reg_ip_min),
        register_rate_limit_ip_per_hour=max(1, reg_ip_hour),
        register_rate_limit_account_per_10min=max(1, reg_acc_10m),
        register_rate_limit_global_per_hour=max(1, reg_global_hour),
        allow_self_registration=allow_self_registration,
        cookie_path=raw_cookie_path,
        deepseek_env_base_url=env_base_url,
        skip_startup_migrations=skip_startup_migrations,
        allow_proxy_fake_ip=allow_proxy_fake_ip,
        ai_trust_env=ai_trust_env,
    )
    validate_settings(settings)
    return settings
