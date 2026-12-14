"""
FişAnalytics — Layer 2 Dual-Token Authentication Routes (CSRF, Rate Limiting, Constant-Time Login)
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from psycopg.errors import UniqueViolation

from app.auth import (
    DUMMY_PASSWORD_HASH,
    clear_refresh_cookie,
    get_current_user,
    hash_password,
    hash_refresh_token,
    issue_session_tokens,
    require_admin,
    rotate_refresh_session,
    verify_csrf_origin,
    verify_password,
)
from app.config import get_settings
from app.database import get_conn
from app.ratelimit import client_ip, enforce_rate_limit
from app.schemas import (
    AdminRevokeRequest,
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    UserProfile,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


def _to_user_profile(row: Dict[str, Any]) -> UserProfile:
    return UserProfile(
        id=row["id"],
        email=row["email"],
        full_name=row["full_name"],
        role=row["role"],
        is_active=row["is_active"],
        created_at=row["created_at"],
    )


def _unauthorized_clear_cookie(detail: str) -> JSONResponse:
    resp = JSONResponse(status_code=status.HTTP_401_UNAUTHORIZED, content={"detail": detail})
    clear_refresh_cookie(resp)
    return resp


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, response: Response) -> AuthResponse:
    settings = get_settings()
    enforce_rate_limit(bucket="auth_register", key=client_ip(request), limit=10, window_seconds=900)

    email_norm = payload.email.strip().lower()
    pw_hash = hash_password(payload.password)

    with get_conn() as conn:
        try:
            with conn.transaction():
                configured_admin = settings.initial_admin_email.strip().lower()
                if configured_admin:
                    role = "admin" if email_norm == configured_admin else "user"
                else:
                    # Double-checked lock: skip global advisory lock once first user exists (P2-2)
                    has_any = conn.execute("SELECT EXISTS(SELECT 1 FROM users) AS any_u").fetchone()
                    if has_any and has_any["any_u"]:
                        role = "user"
                    else:
                        conn.execute("SELECT pg_advisory_xact_lock(hashtext('fis_first_admin_init'))")
                        still_empty = conn.execute("SELECT NOT EXISTS(SELECT 1 FROM users) AS empty").fetchone()
                        role = "admin" if (still_empty and still_empty["empty"]) else "user"

                user = conn.execute(
                    """
                    INSERT INTO users (email, full_name, password_hash, role)
                    VALUES (%s, %s, %s, %s)
                    RETURNING id, email, full_name, role, is_active, token_version, created_at
                    """,
                    (email_norm, payload.full_name.strip(), pw_hash, role),
                ).fetchone()

                access_token, ttl_seconds = issue_session_tokens(
                    conn=conn,
                    user=user,
                    request=request,
                    response=response,
                )
        except UniqueViolation as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email address already exists.",
            ) from exc

    return AuthResponse(
        access_token=access_token,
        expires_in_seconds=ttl_seconds,
        inactivity_timeout_minutes=settings.refresh_token_inactivity_minutes,
        user=_to_user_profile(user),
    )


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, response: Response) -> AuthResponse:
    settings = get_settings()
    ip = client_ip(request)
    email_norm = payload.email.strip().lower()

    enforce_rate_limit(bucket="auth_login_ip", key=ip, limit=15, window_seconds=60)
    enforce_rate_limit(bucket="auth_login_email", key=email_norm, limit=10, window_seconds=60)

    # Release DB connection BEFORE CPU/RAM-heavy Argon2id verify so DB pool never starves (P0-2)
    with get_conn() as conn:
        user = conn.execute(
            """
            SELECT id, email, full_name, password_hash, role, is_active, token_version, created_at
            FROM users
            WHERE email = %s
            """,
            (email_norm,),
        ).fetchone()

    # Constant-time Argon2id check prevents timing side-channel email enumeration (M-4)
    candidate_hash = user["password_hash"] if user else DUMMY_PASSWORD_HASH
    pw_ok = verify_password(payload.password, candidate_hash)

    if not user or not pw_ok:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated by an administrator.",
        )

    with get_conn() as conn:
        with conn.transaction():
            access_token, ttl_seconds = issue_session_tokens(
                conn=conn,
                user=user,
                request=request,
                response=response,
            )

    return AuthResponse(
        access_token=access_token,
        expires_in_seconds=ttl_seconds,
        inactivity_timeout_minutes=settings.refresh_token_inactivity_minutes,
        user=_to_user_profile(user),
    )


@router.post(
    "/refresh",
    response_model=AuthResponse,
    dependencies=[Depends(verify_csrf_origin)],
)
def refresh_session(request: Request, response: Response):
    settings = get_settings()
    enforce_rate_limit(bucket="auth_refresh", key=client_ip(request), limit=45, window_seconds=60)

    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    if not raw_refresh:
        return _unauthorized_clear_cookie("No active refresh session cookie. Please sign in.")

    user, access_token, ttl_seconds, err_detail = rotate_refresh_session(
        raw_refresh_token=raw_refresh,
        request=request,
        response=response,
    )
    if err_detail is not None or user is None or access_token is None or ttl_seconds is None:
        return _unauthorized_clear_cookie(err_detail or "Session expired. Please sign in again.")

    return AuthResponse(
        access_token=access_token,
        expires_in_seconds=ttl_seconds,
        inactivity_timeout_minutes=settings.refresh_token_inactivity_minutes,
        user=_to_user_profile(user),
    )


@router.post("/logout", dependencies=[Depends(verify_csrf_origin)])
def logout(request: Request, response: Response) -> Dict[str, Any]:
    settings = get_settings()
    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    if raw_refresh:
        tok_hash = hash_refresh_token(raw_refresh)
        now = datetime.now(timezone.utc)
        with get_conn() as conn:
            with conn.transaction():
                row = conn.execute(
                    "SELECT family_id FROM refresh_tokens WHERE token_hash = %s",
                    (tok_hash,),
                ).fetchone()
                if row:
                    conn.execute(
                        """
                        UPDATE refresh_tokens
                        SET revoked_at = COALESCE(revoked_at, %s),
                            revoked_reason = COALESCE(revoked_reason, 'user_logout')
                        WHERE family_id = %s
                        """,
                        (now, row["family_id"]),
                    )
    clear_refresh_cookie(response)
    return {"status": "logged_out"}


@router.post("/logout-all")
def logout_all_sessions(
    response: Response,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    """Revokes every refresh token and immediately invalidates all live Access JWTs via token_version."""
    now = datetime.now(timezone.utc)
    with get_conn() as conn:
        with conn.transaction():
            conn.execute(
                "UPDATE users SET token_version = token_version + 1 WHERE id = %s",
                (current_user["id"],),
            )
            conn.execute(
                """
                UPDATE refresh_tokens
                SET revoked_at = COALESCE(revoked_at, %s),
                    revoked_reason = COALESCE(revoked_reason, 'logout_all')
                WHERE user_id = %s AND revoked_at IS NULL
                """,
                (now, current_user["id"]),
            )
    clear_refresh_cookie(response)
    return {"status": "all_sessions_revoked"}


@router.post("/revoke/{user_id}")
def admin_revoke_user_sessions(
    user_id: UUID,
    payload: AdminRevokeRequest,
    _admin: Dict[str, Any] = Depends(require_admin),
) -> Dict[str, Any]:
    """Administrative Revocation: invalidates all active Access & Refresh tokens for target user."""
    now = datetime.now(timezone.utc)
    with get_conn() as conn:
        with conn.transaction():
            updated = conn.execute(
                """
                UPDATE users
                SET token_version = token_version + 1,
                    is_active = CASE WHEN %s THEN FALSE ELSE is_active END
                WHERE id = %s
                RETURNING id, email, is_active, token_version
                """,
                (payload.deactivate_account, user_id),
            ).fetchone()

            if not updated:
                raise HTTPException(status_code=404, detail="Target user not found.")

            res = conn.execute(
                """
                UPDATE refresh_tokens
                SET revoked_at = COALESCE(revoked_at, %s),
                    revoked_reason = COALESCE(revoked_reason, %s)
                WHERE user_id = %s AND revoked_at IS NULL
                """,
                (now, payload.reason, user_id),
            )

    return {
        "status": "revoked",
        "user_id": str(updated["id"]),
        "is_active": updated["is_active"],
        "token_version": updated["token_version"],
        "revoked_refresh_tokens": res.rowcount,
    }


@router.get("/me", response_model=UserProfile)
def get_me(current_user: Dict[str, Any] = Depends(get_current_user)) -> UserProfile:
    return _to_user_profile(current_user)
