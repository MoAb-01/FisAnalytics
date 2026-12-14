"""
FişAnalytics — Layer 2 FastAPI Gateway & Verification Service (Entrypoint)
Shared pooled httpx.AsyncClient, non-blocking /health checks, strict CORS & Security Headers.
"""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import Any, Dict

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.database import close_pool, ensure_schema, init_pool, ping_db
from app.routers.analytics import router as analytics_router
from app.routers.auth import router as auth_router
from app.routers.organization import router as organization_router
from app.routers.receipts import router as receipts_router
from app.storage import get_storage, init_storage

logging.basicConfig(level=logging.INFO, format="[api] %(levelname)s %(message)s")
logger = logging.getLogger("api")


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    cfg = get_settings()
    logger.info("Initializing Layer 2 FastAPI Gateway...")
    init_pool()
    ensure_schema()
    init_storage()
    # Shared keep-alive connection pool to internal Layer 3 AI Engine (P1-3)
    app_instance.state.ai_client = httpx.AsyncClient(
        base_url=cfg.ai_engine_url.rstrip("/"),
        timeout=httpx.Timeout(
            connect=5.0,
            write=30.0,
            read=cfg.ai_engine_timeout_seconds,
            pool=5.0,
        ),
        limits=httpx.Limits(max_connections=20, max_keepalive_connections=10, keepalive_expiry=30.0),
    )
    logger.info(
        "Layer 2 ready. CORS origins=%s | Confidence threshold=%.2f | Inactivity timeout=%dm",
        cfg.allowed_origins_list,
        cfg.confidence_threshold,
        cfg.refresh_token_inactivity_minutes,
    )
    try:
        yield
    finally:
        await app_instance.state.ai_client.aclose()
        close_pool()


settings = get_settings()

app = FastAPI(
    title="FişAnalytics API Gateway",
    version="1.0.0",
    description="Layer 2 FastAPI Gateway, Dual-Token Auth, SHA-256 Deduplication & KDV Verifier",
    docs_url="/docs" if settings.enable_api_docs else None,
    redoc_url="/redoc" if settings.enable_api_docs else None,
    openapi_url="/openapi.json" if settings.enable_api_docs else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Requested-With"],
    expose_headers=["Content-Disposition"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
    if settings.cookie_secure:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith("/api/v1/auth"):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


app.include_router(auth_router)
app.include_router(organization_router)
app.include_router(receipts_router)
app.include_router(analytics_router)


@app.get("/health", tags=["System"])
async def health(request: Request) -> Dict[str, Any]:
    # Offload sync DB & MinIO checks to worker threads so health never blocks asyncio loop (P0-1)
    db_ok, minio_ok = await asyncio.gather(
        asyncio.to_thread(ping_db),
        asyncio.to_thread(get_storage().ping),
    )
    ai_ok = False
    try:
        r = await request.app.state.ai_client.get("/health", timeout=3.0)
        ai_ok = r.status_code == 200
    except Exception:
        ai_ok = False

    overall = "ok" if (db_ok and minio_ok) else "degraded"
    body = {
        "status": overall,
        "services": {
            "postgres": "healthy" if db_ok else "unreachable",
            "minio": "healthy" if minio_ok else "unreachable",
            "ai_engine": "healthy" if ai_ok else "initializing",
        },
    }
    if not (db_ok and minio_ok):
        return JSONResponse(status_code=503, content=body)
    return body
