# FişAnalytics — Four-Layer Turkish Receipt Intelligence Platform

End-to-end receipt capture, spatial multimodal extraction, deterministic KDV arithmetic verification, and SQL analytics platform engineered across four isolated architectural layers.

> The static concept introduction site lives separately in [`previewSite/`](previewSite/).

---

## Architecture

```
Layer 1 (frontend/)  ──HTTPS + Strict CORS──▶  Layer 2 (api/:8000)
  Plain HTML/CSS/JS                               FastAPI Gateway & Verifier
  Netlify-ready SPA                               Dual-Token Auth (15m inactivity)
  [0, 1000] 2D SVG Boxes                          SHA-256 Dedup & KDV Math Check
                                                       │
                             ┌─────────────────────────┴─────────────────────────┐
                             ▼  (Docker private bridge: fis_internal)            ▼
                   Layer 3 (ai-engine:8001)                         Layer 4 (Storage & SQL)
                     OpenCV 4-pt Perspective Deskew                   PostgreSQL 16 (pg_data)
                     PaddleOCR [0, 1000] Spatial Grid                 MinIO S3 (minio_data)
                     ONNX INT8 LayoutLMv3 (ai_models)                 Views: v_category_spending,
                                                                             v_vat_summary
```

Only Layer 2 (`api`, port `8000`) is exposed to the host. PostgreSQL, MinIO, and the AI Engine communicate exclusively over the private `fis_internal` Docker bridge network.

---

## Quick Start

1. **Configure Environment**
   ```powershell
   Copy-Item .env.example .env
   # Update passwords and JWT_SECRET_KEY in .env
   ```

2. **Start Backend Stack (Layers 2, 3, 4)**
   ```powershell
   docker compose up -d --build --wait
   ```
   > On first boot, `ai-engine` downloads `nielsr/layoutlmv3-finetuned-cord`, exports and quantizes it dynamically to ONNX INT8 inside the persistent `ai_models` volume. Subsequent restarts boot in seconds.

3. **Run Layer 1 Frontend Locally**
   ```powershell
   .\frontend\start-frontend.cmd
   # Opens at http://localhost:8080 targeting http://localhost:8000
   ```
   For production deployment on **Netlify**, publish the `frontend/` directory directly (`netlify.toml` and `_redirects` are preconfigured) and add your Netlify origin to `CORS_ALLOWED_ORIGINS` in `.env` with `COOKIE_SECURE=true` and `COOKIE_SAMESITE=none`.

---

## Security & Dual-Token Authentication

- **Access Token**: Short-lived JWT (`15 min`), stored strictly in JavaScript memory (`frontend/js/auth-client.js`), never in `localStorage` or `sessionStorage`.
- **Refresh Token**: Rotating 256-bit opaque token in an `HttpOnly` cookie scoped strictly to `/api/v1/auth`, hashed with SHA-256 in PostgreSQL `refresh_tokens`.
- **15-Minute Sliding Inactivity Expiration**: Sessions remain active during continuous use and automatically require re-authentication after 15 minutes of inactivity (`REFRESH_TOKEN_INACTIVITY_MINUTES=15`).
- **Safeguards**: Automatic silent `401` token renewal, Refresh Token Rotation with token-family replay revocation, and instant Administrative Revocation (`users.token_version`, `/api/v1/auth/logout-all`, `/api/v1/auth/revoke/{user_id}`).
