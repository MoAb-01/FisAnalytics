"""
FişAnalytics — Layer 2 Configuration (DR-1.2, DR-1.4, H-3, L-1)
Enforces JWT secret entropy, pinned HS256 algorithm, strict CORS origin parsing,
and cookie SameSite/Secure consistency at startup.
"""

from __future__ import annotations

import os
from functools import lru_cache
from typing import List, Literal
from urllib.parse import quote_plus

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # PostgreSQL 16 (Layer 4)
    postgres_host: str = "postgres"
    postgres_port: int = 5432
    postgres_db: str = "fisanalytics"
    postgres_user: str = "fis_app"
    postgres_password: str = ""

    # MinIO S3 Object Storage (Layer 4)
    minio_endpoint: str = "http://minio:9000"
    minio_root_user: str = "fis_minio"
    minio_root_password: str = ""
    minio_bucket: str = "fis-receipts"

    # Layer 3 AI Engine (internal bridge network only)
    ai_engine_url: str = "http://ai-engine:8001"
    ai_internal_secret: str = ""
    ai_engine_timeout_seconds: float = 120.0

    # Verification, Docs & Bootstrap Controls
    confidence_threshold: float = 0.85
    math_tolerance: float = 0.02
    max_upload_size_mb: int = 15
    enable_api_docs: bool = False
    initial_admin_email: str = ""

    # Strict CORS Whitelist (DR-1.2)
    cors_allowed_origins: str = (
        "http://localhost:8080,http://127.0.0.1:8080,"
        "http://localhost:5500,http://127.0.0.1:5500"
    )

    # Dual-Token Authentication & 15-Minute Sliding Inactivity Expiration
    jwt_secret_key: str
    jwt_algorithm: Literal["HS256"] = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_inactivity_minutes: int = 15
    refresh_token_absolute_days: int = 7
    refresh_cookie_name: str = "fis_refresh_token"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    @field_validator("jwt_secret_key")
    @classmethod
    def validate_jwt_secret(cls, v: str) -> str:
        val = (v or "").strip()
        if len(val) < 32:
            raise ValueError("JWT_SECRET_KEY must be at least 32 characters long.")
        low = val.lower()
        if "change-me" in low or "change_me" in low or low == "secret":
            raise ValueError("JWT_SECRET_KEY must not use a placeholder value.")
        return val

    @field_validator("cookie_samesite", mode="before")
    @classmethod
    def normalize_samesite(cls, v: str) -> str:
        return str(v or "lax").strip().lower()

    @model_validator(mode="after")
    def validate_cookie_pair(self) -> "Settings":
        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise ValueError("COOKIE_SAMESITE=none requires COOKIE_SECURE=true.")
        return self

    @property
    def database_url(self) -> str:
        override = os.getenv("DATABASE_URL")
        if override:
            return override
        user_q = quote_plus(self.postgres_user)
        pass_q = quote_plus(self.postgres_password)
        return (
            f"postgresql://{user_q}:{pass_q}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def allowed_origins_list(self) -> List[str]:
        origins = [o.strip().rstrip("/") for o in self.cors_allowed_origins.split(",") if o.strip()]
        return [o for o in origins if o != "*"]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
