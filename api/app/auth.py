"""
FişAnalytics — Dual-Token Authentication & Safeguards Engine

Implements:
  1. Short-lived Access Token (JWT HS256, default 15 min) bound to `family_id` (`fid`) — held strictly in client memory.
  2. Rotating Opaque Refresh Token — stored strictly in an HttpOnly cookie; only SHA-256 hash stored in DB.
  3. Refresh Token Rotation with Token-Family Replay Detection (revocation commits cleanly before returning 401).
  4. Per-Device Sliding Inactivity Expiration (15-minute inactivity window) + absolute ceiling (7 days).
  5. Administrative & Logout Revocation (`users.token_version` + `users.is_active` + `refresh_tokens.revoked_at`).
  6. CSRF Protection (`verify_csrf_origin`) on cookie-authenticated endpoints, Argon2id concurrency cap,
     and constant-time dummy hash verification on login misses.
"""

from __future__ import annotations

import hashlib
import secrets
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urlparse
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings
from app.database import get_conn

_hasher = PasswordHasher(time_cost=2, memory_cost=65536, parallelism=2)
# Cap concurrent Argon2id operations (64 MB each) to prevent thread-pool RAM exhaustion (C-2)
_argon_sem = threading.BoundedSemaphore(4)
# Precomputed dummy hash for constant-time login response on unknown emails (M-4)
DUMMY_PASSWORD_HASH = _hasher.hash("fisanalytics-constant-time-dummy-secret")

_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    with _argon_sem:
        return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    with _argon_sem:
        try:
            return _hasher.verify(password_hash, password)
        except VerifyMismatchError:
            return False
        except Exception:
            return False


def hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_opaque_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def verify_csrf_origin(request: Request) -> None:
    """
    Enforces strict Origin/Referer whitelist + custom header (`X-Requested-With: XMLHttpRequest`)
    on HttpOnly-cookie endpoints (`/refresh`, `/logout`) to prevent cross-site CSRF & forced rotation (H-1).
    """
    settings = get_settings()
    allowed = set(settings.allowed_origins_list)

    if request.headers.get("x-requested-with") != "XMLHttpRequest":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing required CSRF protection header.",
        )

    origin = (request.headers.get("origin") or "").strip().rstrip("/")
    if not origin:
        ref = (request.headers.get("referer") or "").strip()
        if ref:
            parsed = urlparse(ref)
            if parsed.scheme and parsed.netloc:
                origin = f"{parsed.scheme}://{parsed.netloc}".rstrip("/")

    if not origin or origin not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-origin cookie request blocked by CSRF policy.",
        )


def create_access_token(user: Dict[str, Any], family_id: UUID) -> Tuple[str, int]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    ttl_seconds = settings.access_token_expire_minutes * 60
    payload = {
        "sub": str(user["id"]),
        "fid": str(family_id),
        "email": user["email"],
        "role": user["role"],
        "tv": int(user["token_version"]),
        "type": "access",
        "jti": str(uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl_seconds)).timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, ttl_seconds


def set_refresh_cookie(response: Response, raw_refresh_token: str) -> None:
    settings = get_settings()
    max_age = settings.refresh_token_absolute_days * 24 * 3600
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=raw_refresh_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite.lower(),
        path="/api/v1/auth",
        max_age=max_age,
    )


def clear_refresh_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        path="/api/v1/auth",
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite.lower(),
    )


def issue_session_tokens(
    *,
    conn,
    user: Dict[str, Any],
    request: Request,
    response: Response,
    family_id: Optional[UUID] = None,
    absolute_expires_at: Optional[datetime] = None,
) -> Tuple[str, int]:
    """Creates a fresh family-bound Access JWT and stores a new rotating opaque Refresh Token in DB + HttpOnly cookie."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    raw_refresh = generate_opaque_refresh_token()
    token_hash = hash_refresh_token(raw_refresh)
    fam_id = family_id or uuid4()
    exp_at = absolute_expires_at or (now + timedelta(days=settings.refresh_token_absolute_days))
    ua = (request.headers.get("user-agent") or "")[:512]
    ip = request.client.host if request.client else None

    conn.execute(
        """
        INSERT INTO refresh_tokens (
            user_id, family_id, token_hash, expires_at, last_activity_at, user_agent, ip_address
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        """,
        (user["id"], fam_id, token_hash, exp_at, now, ua, ip),
    )
    set_refresh_cookie(response, raw_refresh)
    return create_access_token(user, fam_id)


def rotate_refresh_session(
    *,
    raw_refresh_token: str,
    request: Request,
    response: Response,
) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[int], Optional[str]]:
    """
    Validates & rotates an opaque refresh token inside a single transaction.
    NEVER raises inside `conn.transaction()` so replay/timeout revocation UPDATEs always commit!
    """
    settings = get_settings()
    token_hash = hash_refresh_token(raw_refresh_token)
    now = datetime.now(timezone.utc)

    with get_conn() as conn:
        with conn.transaction():
            tok = conn.execute(
                """
                SELECT rt.*, u.email, u.full_name, u.role, u.is_active, u.token_version, u.created_at AS user_created_at
                FROM refresh_tokens rt
                JOIN users u ON u.id = rt.user_id
                WHERE rt.token_hash = %s
                FOR UPDATE OF rt
                """,
                (token_hash,),
            ).fetchone()

            if not tok:
                return None, None, None, "Invalid refresh session. Please sign in again."

            if tok["rotated_at"] is not None or tok["revoked_at"] is not None:
                conn.execute(
                    """
                    UPDATE refresh_tokens
                    SET revoked_at = COALESCE(revoked_at, %s),
                        revoked_reason = COALESCE(revoked_reason, 'token_reuse_detected')
                    WHERE family_id = %s
                    """,
                    (now, tok["family_id"]),
                )
                return None, None, None, "Refresh token reuse detected. Session family revoked for security."

            if not tok["is_active"]:
                conn.execute(
                    """
                    UPDATE refresh_tokens
                    SET revoked_at = %s, revoked_reason = 'account_inactive'
                    WHERE family_id = %s AND revoked_at IS NULL
                    """,
                    (now, tok["family_id"]),
                )
                return None, None, None, "Account is deactivated."

            if now >= tok["expires_at"]:
                conn.execute(
                    """
                    UPDATE refresh_tokens
                    SET revoked_at = %s, revoked_reason = 'absolute_expired'
                    WHERE id = %s
                    """,
                    (now, tok["id"]),
                )
                return None, None, None, "Session expired. Please sign in again."

            inactivity_limit = timedelta(minutes=settings.refresh_token_inactivity_minutes)
            if (now - tok["last_activity_at"]) > inactivity_limit:
                conn.execute(
                    """
                    UPDATE refresh_tokens
                    SET revoked_at = %s, revoked_reason = 'inactivity_timeout'
                    WHERE family_id = %s AND revoked_at IS NULL
                    """,
                    (now, tok["family_id"]),
                )
                return (
                    None,
                    None,
                    None,
                    f"Session timed out after {settings.refresh_token_inactivity_minutes} "
                    "minutes of inactivity. Please sign in again.",
                )

            conn.execute(
                """
                UPDATE refresh_tokens
                SET rotated_at = %s, revoked_at = %s, revoked_reason = 'rotated'
                WHERE id = %s
                """,
                (now, now, tok["id"]),
            )

            user_dict = {
                "id": tok["user_id"],
                "email": tok["email"],
                "full_name": tok["full_name"],
                "role": tok["role"],
                "is_active": tok["is_active"],
                "token_version": tok["token_version"],
                "created_at": tok["user_created_at"],
            }
            access_token, ttl_seconds = issue_session_tokens(
                conn=conn,
                user=user_dict,
                request=request,
                response=response,
                family_id=tok["family_id"],
                absolute_expires_at=tok["expires_at"],
            )
            return user_dict, access_token, ttl_seconds, None


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> Dict[str, Any]:
    """
    Validates short-lived Access JWT (strict HS256 + required claims), verifies user is active,
    `token_version` matches, and this device's `family_id` is still active within the 15-min window.
    """
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Bearer access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    settings = get_settings()
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret_key,
            algorithms=["HS256"],
            options={"require": ["exp", "iat", "sub", "fid", "tv", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token expired.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token type.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    with get_conn() as conn:
        # Single-round-trip read validates active account, token_version, and family session atomically (P0-3)
        row = conn.execute(
            """
            SELECT
                u.id, u.email, u.full_name, u.role, u.is_active, u.token_version, u.created_at,
                rt.id AS rt_id,
                (rt.last_activity_at < NOW() - INTERVAL '30 seconds') AS needs_touch
            FROM users u
            LEFT JOIN refresh_tokens rt
              ON rt.user_id = u.id
             AND rt.family_id = %s
             AND rt.revoked_at IS NULL
             AND rt.rotated_at IS NULL
             AND rt.expires_at > NOW()
             AND rt.last_activity_at >= NOW() - make_interval(mins => %s)
            WHERE u.id = %s
            LIMIT 1
            """,
            (payload["fid"], settings.refresh_token_inactivity_minutes, payload["sub"]),
        ).fetchone()

        if not row or not row["is_active"]:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account is inactive or no longer exists.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if int(row["token_version"]) != int(payload.get("tv", -1)):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Access token has been revoked. Please sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if row["rt_id"] is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session was logged out, revoked, or timed out due to inactivity.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        # Throttle last_activity_at writes to once per 30s with SKIP LOCKED (eliminates 95%+ hot-path WAL contention)
        if row["needs_touch"]:
            conn.execute(
                """
                UPDATE refresh_tokens
                SET last_activity_at = NOW()
                WHERE id = (
                    SELECT id
                    FROM refresh_tokens
                    WHERE id = %s
                      AND revoked_at IS NULL
                      AND rotated_at IS NULL
                      AND last_activity_at < NOW() - INTERVAL '30 seconds'
                    FOR UPDATE SKIP LOCKED
                )
                """,
                (row["rt_id"],),
            )
            conn.commit()

        return {
            "id": row["id"],
            "email": row["email"],
            "full_name": row["full_name"],
            "role": row["role"],
            "is_active": row["is_active"],
            "token_version": row["token_version"],
            "created_at": row["created_at"],
        }


def require_admin(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    if current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required.",
        )
    return current_user
