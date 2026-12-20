<div align="center">

<img src="previewSite/assets/logo.svg" alt="FişAnalytics" width="240" />

**A full stack analytical payments extraction platform**

[Türkçe](README.md) · **English**

</div>

---

FişAnalytics is a four-layer, local-first document AI and financial ledger platform built for Turkish retail receipts and e-Fatura documents. Every receipt image or multi-page PDF is processed locally on consumer CPUs using a custom **HERO** (*Hybrid Extraction & Receipt Organizer*) : a quantized small ONNX INT8 LayoutLMv3 + RapidOCR (PP-OCRv5 Latin) pipeline, then audited deterministically by a FastAPI financial verifier before persisting to PostgreSQL 16 and MinIO S3 storage.

## Table of Contents

- [System Architecture](#four-layer-system-architecture)
- [AI Engine & Benchmarks](#hero-ai-engine--benchmarks)
- [API Endpoints](#api-endpoints-layer-2-fastapi-gateway)
- [Database Schema](#database-schema--analytical-views-layer-4)
- [Security](#security--verification-controls)
- [Quick Start](#quick-start-hybrid-local-stack)
- [Repository Layout](#repository-layout)
- [Team](#team)

---

## Four-Layer System Architecture

FişAnalytics separates UI rendering, security/financial verification, ML inference, and persistent storage across four decoupled layers:

<p align="center">
  <img src=".github/diagrams/system_architecture_en.svg" alt="FişAnalytics System Architecture" width="560" />
</p>

| Layer | Directory / Service | Responsibility |
| :--- | :--- | :--- |
| **Layer 1 : Web UI** | [`frontend/`](frontend/) | Document inspection SPA, dual-token session lifecycle, interactive bounding overlay, CSV/JSON export, and fallback [`login-backup.html`](frontend/login-backup.html). |
| **Layer 2 : Gateway & Verifier** | [`api/`](api/) | FastAPI gateway, Dual-Token Auth (`auth.py`), sliding-window rate limiter, magic-byte `.jpg`/`.png`/`.pdf` validator, SHA-256 deduplication, and deterministic math & confidence verifier. |
| **Layer 3 : AI Engine** | [`ai-engine/`](ai-engine/) | OpenCV preprocessing, RapidOCR PP-OCRv5 Latin (`ocr.py`), 236.18 MB ONNX INT8 LayoutLMv3 token classifier, Turkish cross-field fiscal solver, and table extraction (`classifier.py`). |
| **Layer 4 : Storage** | [`db/`](db/), [`docker-compose.yml`](docker-compose.yml) | PostgreSQL 16 (`users`, `refresh_tokens`, `organizations`, `receipts`, `receipt_items`, `v_category_spending`, `v_vat_summary`) + MinIO S3-compatible object storage (`originals/` & `previews/`). |

---

## HERO AI Engine & Benchmarks

HERO is trained via domain-adaptive transfer learning from `nielsr/layoutlmv3-finetuned-cord` on 854 training + 107 validation real Turkish retail receipts from MIT-licensed datasets, using identical RapidOCR (PP-OCRv5 Latin) word alignment to eliminate train/serve skew, then exported and dynamically quantized to 236.18 MB ONNX INT8.

All models below were benchmarked on the exact same 107 untouched held-out real Turkish retail receipts (`seed = 42`, zero test leakage, `±0.05 TL` financial tolerance). Below, we also put our initial primitive model **HERO 0.5** (before training) as the baseline:

| Metric | **HERO + Solver** | HERO 0.5 | DeepSeek-OCR 2 | DeepSeek-OCR v1 | Gemini 4 Hydrogen |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Total Exact (`±0.05 TL`)** | **98.13%** | 73.83% | 80.37% | 76.64% | 100.0% |
| **KDV / Tax Exact (`±0.05 TL`)** | **98.13%** | 88.79% | 75.70% | 71.96% | 100.0% |
| **Date Exact (ISO)** | **95.19%** | 91.35% | 97.12% | 88.46% | 99.04% |
| **Merchant Match** | **96.23%** | 81.13% | 91.51% | 93.40% | 99.06% |
| **Verified Hallucination Rate** | **0.00%** | 4.67% | 7.48% | 6.54% | 0.00% |
| **Median Latency (`p50`)** | **3.23 s** | 3.19 s | 16.42 s | 11.56 s | 6.41 s |
| **Worst-Case Latency (`max`)** | **6.85 s** | 8.53 s | 472.58 s | 425.23 s | 36.82 s |
| **Model Footprint & Hardware** | **236.18 MB · Local CPU** | 236.17 MB · Local CPU | 6.8 GB VRAM · T4 GPU | 6.8 GB VRAM · T4 GPU | Cloud API |

---

## API Endpoints (Layer 2 FastAPI Gateway)

All API endpoints are served under [`api/app/main.py`](api/app/main.py) (port `8000`):

| Group | Method & Path | Description |
| :--- | :--- | :--- |
| **System** | `GET /health` | Concurrent DB, MinIO, and internal AI Engine health probe. |
| **Auth** | `POST /api/v1/auth/register` | Create user account. |
| | `POST /api/v1/auth/login` | Issue 15-min HS256 JWT Access Token + HttpOnly Rotating Refresh Cookie. |
| | `POST /api/v1/auth/refresh` | Silent token rotation with reuse detection & 15-min sliding inactivity window. |
| | `POST /api/v1/auth/logout` | Revoke active refresh token family & clear cookie (CSRF-checked). |
| | `POST /api/v1/auth/logout-all` | Bump `token_version` & revoke all device sessions for current user. |
| | `POST /api/v1/auth/revoke/{user_id}` | Admin endpoint to revoke all sessions for a target user. |
| | `GET /api/v1/auth/me` | Return authenticated user profile. |
| **Organization** | `GET /api/v1/organization` · `PUT /api/v1/organization` | Retrieve or update corporate/organization profile (`organization_name`, `industry`, `tax_id`, `team_size`). |
| **Receipts** | `POST /api/v1/receipts/upload` | Validate magic bytes (`.jpg`/`.png`/`.pdf`, max 15 MB), deduplicate via SHA-256 (`HTTP 409`), store raw file in MinIO, run HERO, run KDV verifier, save row & items. |
| | `GET /api/v1/receipts` | List user receipts with `status`, `category`, `date_from`, `date_to`, `search`, `limit`, `offset` filters. |
| | `GET /api/v1/receipts/{receipt_id}` | Full receipt detail with `line_items`, `[0, 1000]` `field_bboxes`, confidences & verification reasons. |
| | `GET /api/v1/receipts/{receipt_id}/image` | Stream normalized 1280px JPEG preview image (fallback to original). |
| | `GET /api/v1/receipts/{receipt_id}/original` | Chunked streaming download of original `.jpg`/`.png`/`.pdf` from MinIO. |
| | `PATCH /api/v1/receipts/{receipt_id}` | Human-in-the-loop edit / verify (`mark_verified=true`), re-running deterministic KDV math check. |
| | `DELETE /api/v1/receipts/{receipt_id}` | Delete receipt record and purge original + preview objects from MinIO. |
| **Analytics** | `GET /api/v1/analytics/overview` | Total spend, subtotal, KDV, verified vs. needs-review counts. |
| | `GET /api/v1/analytics/categories` | Category spending aggregates from `v_category_spending`. |
| | `GET /api/v1/analytics/vat` | Tiered KDV breakdown (`1%`, `8%`, `10%`, `18%`, `20%`) from `v_vat_summary`. |
| | `GET /api/v1/analytics/export` | Export filtered receipts & KDV ledger as UTF-8 BOM `;`-delimited **CSV** or **JSON**. |

---

## Database Schema & Analytical Views (Layer 4)

<p align="center">
  <img src=".github/diagrams/db_er_diagram.svg" alt="FişAnalytics Database ER Diagram" width="840" />
</p>

- **`users` & `refresh_tokens`**: User credentials, roles (`user` | `admin`), `token_version`, refresh token family tracking (`family_id`, `last_activity_at`, `rotated_at`, `revoked_at`, `revoked_reason`).
- **`organizations`**: Per-owner corporate metadata (`organization_name`, `industry`, `team_size`, `tax_id`).
- **`receipts`**: Per-user unique SHA-256 `(user_id, file_hash)`, MinIO `image_uri`, extracted totals (`subtotal`, `vat_total`, `grand_total`), `min_confidence`, `math_check_passed`, `status` (`PROCESSING` | `NEEDS_REVIEW` | `VERIFIED` | `FAILED`), `field_bboxes` JSONB, stored `effective_date`, covering & GIN trigram merchant search indexes.
- **`receipt_items`**: Ordered line items (`line_order`, `description`, `quantity`, `unit_price`, `line_total`, `vat_rate`, `bbox`, `confidence`).
- **Analytical Views**:
  - `v_category_spending` : Monthly category rollups (`VERIFIED` + `NEEDS_REVIEW`).
  - `v_vat_summary` : Single-pass window query computing item-level vs. header-level KDV totals per tier and day.

---

## Security & Verification Controls

- **Dual-Token Authentication**: Short-lived (`15 min`) HS256 JWT access tokens held strictly in JavaScript memory (`auth-client.js`), paired with HttpOnly `SameSite=Lax` refresh tokens (`7 days` absolute, `15 min` sliding inactivity) featuring automatic silent 401 renewal, token rotation, reuse detection (entire family revocation), and admin revocation (`POST /api/v1/auth/revoke/{user_id}`).
- **Upload Hardening & Deduplication**: Strict 15 MB ceiling, magic-byte validation (`\xff\xd8\xff`, `\x89PNG`, `%PDF-`), 25 MP decompression-bomb guard (`MAX_DECODE_PIXELS = 25_000_000`), and per-user SHA-256 `UniqueViolation` deduplication.
- **Internal AI Isolation**: Layer 3 listens only internally and validates `X-Internal-Secret` using constant-time `hmac.compare_digest` before running CPU-bounded inference (`AI_MAX_IN_FLIGHT = 5`).
- **Strict Headers & Container Hardening**: `no-new-privileges:true`, `cap_drop: ALL`, `pids_limit`, explicit `CORS_ALLOWED_ORIGINS` whitelist, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and non-root execution.

---

## Quick Start (Hybrid Local Stack)

### Prerequisites
- **Docker Desktop** (running)
- **Python 3.11+** with [`ai-engine/requirements.txt`](ai-engine/requirements.txt) dependencies installed (`ai-engine/.venv`)
- Active HERO model bundle inside `ai-engine/local_models/` (`layoutlmv3_int8.onnx`, `model_meta.json`, `processor/`, `rapidocr/`)

### 1. Configure Environment
```powershell
copy .env.example .env
# Edit .env and set strong secrets for:
# POSTGRES_PASSWORD, MINIO_ROOT_PASSWORD, JWT_SECRET_KEY (64-char hex), AI_INTERNAL_SECRET
```
Ensure `.env` points Docker API at the native AI engine:
```env
AI_ENGINE_URL=http://host.docker.internal:8001
```

### 2. Launch Full Stack
Run [`start-fisanalytics.cmd`](start-fisanalytics.cmd):
1. Verifies Docker Desktop is running
2. Launches the Native Windows AI Engine (`ai-engine/start-ai-engine.cmd`) 
3. Starts Docker `postgres`, `minio`, and `api`
4. Serves the Layer 1 Frontend at `http://localhost:8080` and opens it in your browser

To run the AI Engine inside Docker Linux instead (all-in-Docker), set `AI_ENGINE_URL=http://ai-engine:8001` in `.env` and run `docker compose up -d --build`.

---

## Repository Layout

```text
FisAnalytics/
├── README.md                       # Primary Turkish documentation
├── README.en.md                    # English documentation
├── docker-compose.yml              # PostgreSQL 16, MinIO, FastAPI API Gateway, optional Docker AI Engine
├── start-fisanalytics.cmd          # Hybrid launcher (Native AI Engine :8001 + Docker Core :8000 + UI :8080)
├── .env.example                    # Environment variable template
├── ai-engine/                      # Layer 3 : AI Engine (OpenCV + RapidOCR + ONNX INT8 LayoutLMv3)
│   ├── app/
│   │   ├── main.py                 # Internal FastAPI service (/health, /internal/extract)
│   │   ├── preprocess.py           # Multi-page PDF decoding, perspective warp, skew & CLAHE
│   │   ├── ocr.py                  # RapidOCR PP-OCRv5 Latin + [0, 1000] grid + header fallback
│   │   └── classifier.py           # ONNX INT8 LayoutLMv3 + Turkish Fiscal Solver + e-Fatura table parser
│   ├── scripts/prepare_model.py    # ONNX FP32 export + dynamic QInt8 quantization
│   └── start-ai-engine.cmd
├── api/                            # Layer 2 : FastAPI Gateway, Dual-Token Auth & KDV Verifier
│   └── app/
│       ├── main.py                 # CORS, Security Headers, pooled httpx client, routers
│       ├── config.py               # Pydantic settings & cookie/JWT validators
│       ├── auth.py                 # HS256 JWT + rotating SHA-256 refresh tokens
│       ├── verifier.py             # Magic bytes, SHA-256 dedup, KDV arithmetic & confidence routing
│       └── routers/                # auth.py, organization.py, receipts.py, analytics.py
├── db/init/01_schema.sql           # PostgreSQL 16 schema, indexes & analytical SQL views
├── Docs/                           # Technical documentation, benchmark charts & research paper
│   └── FisAnalytics_Paper.pdf      # FişAnalytics technical paper (PDF)
├── frontend/                       # Layer 1 : Operational Turkish Analytics & Inspector SPA
│   ├── index.html                  # Wired Analytics workspace (+ Dual-Token gate)
│   ├── login-backup.html           # Backup of legacy login/inspector screen
│   ├── js/analytics-app.js         # Charts, inspection modal, BBox overlay & CRUD wiring
│   └── js/auth-client.js           # In-memory Access Token + silent 401 refresh handler
├── previewSite/                    # Public product showcase & benchmark microsite
└── scripts/                        # Reproducible dataset prep, Colab notebooks, error audits & benchmarks
```

---

## Team

- **Mohamed G.E.A.E Abdou** : Systems Engineer · [GitHub](https://github.com/MoAb-01) · [LinkedIn](https://www.linkedin.com/in/contact-mohamed-abdou/)
- **Özgür Umut Pirinç** : Vision Engineer · [GitHub](https://github.com/ozgurumutpirinc) · [LinkedIn](https://www.linkedin.com/in/ozgur-umut-pirinc/)
- **Metahan Orhan** : Backend & Verification Engineer · [GitHub](https://github.com/metahanorhan) · [LinkedIn](https://www.linkedin.com/in/metahanorhan/)
