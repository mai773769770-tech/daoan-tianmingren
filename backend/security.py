"""Password hashing, signed session tokens, and API key encryption utilities."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, Optional

from cryptography.fernet import Fernet, InvalidToken

PBKDF2_ITERATIONS = 260_000


def hash_password(password: str) -> str:
    """Hash a password with PBKDF2-HMAC-SHA256 and a random 16-byte salt."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("ascii"),
        PBKDF2_ITERATIONS,
    )
    digest = base64.urlsafe_b64encode(dk).decode("ascii")
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password against a stored hash using constant-time comparison."""
    try:
        scheme, iter_s, salt, digest = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_s)
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("ascii"),
            iterations,
        )
        candidate = base64.urlsafe_b64encode(dk).decode("ascii")
        return hmac.compare_digest(candidate, digest)
    except Exception:
        return False


def default_student_password(account: str) -> str:
    """Deterministic initial password rule for dev/demo students: last 6 chars of account, left-padded with '0' if < 6."""
    cleaned = str(account or "").strip()
    if len(cleaned) >= 6:
        return cleaned[-6:]
    return cleaned.rjust(6, "0")


_RAND_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"
_RAND_LOWER = "abcdefghjkmnpqrstuvwxyz"
_RAND_DIGIT = "23456789"
_RAND_ALL = _RAND_UPPER + _RAND_LOWER + _RAND_DIGIT


def generate_random_student_password(length: int = 10) -> str:
    """Generate a cryptographically secure random one-time password for production student creation/reset."""
    n = max(10, int(length))
    chars = [
        secrets.choice(_RAND_UPPER),
        secrets.choice(_RAND_LOWER),
        secrets.choice(_RAND_DIGIT),
        *[secrets.choice(_RAND_ALL) for _ in range(n - 3)],
    ]
    # Fisher-Yates shuffle using CSPRNG
    for i in range(len(chars) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        chars[i], chars[j] = chars[j], chars[i]
    return "".join(chars)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + pad)


def sign_session_token(payload: Dict[str, Any], secret_key: str, ttl_seconds: int) -> str:
    """Create a compact HMAC-SHA256 signed token (headerless payload.sig)."""
    now = int(time.time())
    body = {
        **payload,
        "iat": now,
        "exp": now + ttl_seconds,
        "jti": secrets.token_hex(8),
    }
    encoded = _b64url_encode(json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    sig = hmac.new(secret_key.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
    return f"{encoded}.{_b64url_encode(sig)}"


def verify_session_token(token: str, secret_key: str) -> Optional[Dict[str, Any]]:
    """Verify token signature and expiration; return payload dict or None."""
    if not token or "." not in token:
        return None
    try:
        encoded, sig_b64 = token.split(".", 1)
        expected = hmac.new(secret_key.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
        actual = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected, actual):
            return None
        payload = json.loads(_b64url_decode(encoded).decode("utf-8"))
        if not isinstance(payload, dict):
            return None
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def _fernet_for(secret_key: str) -> Fernet:
    key_bytes = hashlib.sha256(f"daoan-ai-key-v1:{secret_key}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(key_bytes))


def encrypt_secret(plaintext: str, secret_key: str) -> str:
    if not plaintext:
        return ""
    return _fernet_for(secret_key).encrypt(plaintext.encode("utf-8")).decode("ascii")


def decrypt_secret_strict(ciphertext: str, secret_key: str) -> tuple[str, bool]:
    """Decrypt Fernet ciphertext; returns (plaintext, decrypt_failed)."""
    raw = str(ciphertext or "").strip()
    if not raw:
        return "", False
    try:
        return _fernet_for(secret_key).decrypt(raw.encode("ascii")).decode("utf-8"), False
    except (InvalidToken, ValueError):
        return "", True


def decrypt_secret(ciphertext: str, secret_key: str) -> str:
    plaintext, failed = decrypt_secret_strict(ciphertext, secret_key)
    return "" if failed else plaintext


def mask_api_key(key: str) -> str:
    """Return a masked display string such as sk-****7981 without exposing the key."""
    raw = str(key or "").strip()
    if not raw:
        return ""
    if len(raw) <= 6:
        return "****"
    prefix = raw[:3] if raw.startswith("sk-") else raw[:2]
    suffix = raw[-4:]
    return f"{prefix}****{suffix}"
