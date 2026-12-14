-- ============================================================================
-- FişAnalytics — PostgreSQL 16 Schema, High-Load Indexes & Analytical SQL Views
-- Implements FR-4.2, FR-4.3, Organization Profile, and Dual-Token Persistence
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ----------------------------------------------------------------------------
-- Shared trigger to keep updated_at accurate on every row modification
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- Authentication: Users & Rotating Refresh Tokens (15-min sliding inactivity)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) UNIQUE NOT NULL,
    full_name     VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,
    role          VARCHAR(20) NOT NULL DEFAULT 'user'
                  CHECK (role IN ('user', 'admin')),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    token_version INTEGER NOT NULL DEFAULT 1,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family_id        UUID NOT NULL,
    token_hash       CHAR(64) UNIQUE NOT NULL,
    expires_at       TIMESTAMPTZ NOT NULL,
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    rotated_at       TIMESTAMPTZ,
    revoked_at       TIMESTAMPTZ,
    revoked_reason   VARCHAR(64),
    user_agent       TEXT,
    ip_address       VARCHAR(64),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
) WITH (fillfactor = 80);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id   ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_id ON refresh_tokens(family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires   ON refresh_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_active_session
    ON refresh_tokens (user_id, family_id)
    WHERE revoked_at IS NULL AND rotated_at IS NULL;

-- ----------------------------------------------------------------------------
-- Organization Profile (Admin Post-Sign-In Onboarding & Export Metadata)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organizations (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id        UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_name    VARCHAR(120) NOT NULL,
    industry             VARCHAR(120) NOT NULL,
    team_size            VARCHAR(32) NOT NULL DEFAULT '1-5',
    business_description VARCHAR(280),
    tax_id               VARCHAR(16),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_organizations_updated_at
    BEFORE UPDATE ON organizations
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- Table 1: receipts (Spec Section 3.1 — FR-4.2)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS receipts (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_hash         CHAR(64) NOT NULL,
    image_uri         TEXT NOT NULL,
    merchant_name     VARCHAR(255),
    category          VARCHAR(100),
    receipt_date      TIMESTAMP,
    subtotal          NUMERIC(10, 2),
    vat_total         NUMERIC(10, 2),
    grand_total       NUMERIC(10, 2),
    min_confidence    REAL,
    math_check_passed BOOLEAN,
    status            VARCHAR(20) NOT NULL DEFAULT 'PROCESSING'
                      CHECK (status IN ('PROCESSING', 'NEEDS_REVIEW', 'VERIFIED', 'FAILED')),
    field_bboxes      JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    effective_date    TIMESTAMP GENERATED ALWAYS AS (
                          COALESCE(receipt_date, created_at AT TIME ZONE 'UTC')
                      ) STORED,
    CONSTRAINT uq_receipts_user_file_hash UNIQUE (user_id, file_hash)
);

CREATE TRIGGER trg_receipts_updated_at
    BEFORE UPDATE ON receipts
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- High-load composite, covering & trigram indexes (P1-1)
CREATE INDEX IF NOT EXISTS idx_receipts_user_effdate
    ON receipts (user_id, effective_date DESC, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_user_status_effdate
    ON receipts (user_id, status, effective_date DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_analytics_cover
    ON receipts (user_id, effective_date DESC, LOWER(COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')))
    INCLUDE (status, subtotal, vat_total, grand_total)
    WHERE status IN ('VERIFIED', 'NEEDS_REVIEW');
CREATE INDEX IF NOT EXISTS idx_receipts_merchant_trgm
    ON receipts USING GIN (LOWER(merchant_name) gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- Table 2: receipt_items (Spec Section 3.2 — FR-4.2)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS receipt_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_id  UUID NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
    line_order  INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    quantity    NUMERIC(10, 3) DEFAULT 1.000,
    unit_price  NUMERIC(10, 2),
    line_total  NUMERIC(10, 2),
    vat_rate    NUMERIC(5, 2),
    bbox        JSONB,
    confidence  REAL
);

CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt_order
    ON receipt_items (receipt_id, line_order ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt_vat_cover
    ON receipt_items (receipt_id) INCLUDE (vat_rate, line_total);

-- ----------------------------------------------------------------------------
-- Analytical SQL View 1: v_category_spending (Spec Section 3.3 — FR-4.3)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_category_spending AS
SELECT
    r.user_id,
    COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized') AS category,
    DATE_TRUNC('month', r.effective_date)::DATE AS month,
    COUNT(r.id) AS receipt_count,
    COALESCE(SUM(r.subtotal), 0)::NUMERIC(12, 2) AS subtotal_sum,
    COALESCE(SUM(r.vat_total), 0)::NUMERIC(12, 2) AS vat_total_sum,
    COALESCE(SUM(r.grand_total), 0)::NUMERIC(12, 2) AS grand_total_sum,
    COUNT(r.id) FILTER (WHERE r.status = 'VERIFIED') AS verified_count,
    COUNT(r.id) FILTER (WHERE r.status = 'NEEDS_REVIEW') AS review_count
FROM receipts r
WHERE r.status IN ('VERIFIED', 'NEEDS_REVIEW')
GROUP BY
    r.user_id,
    COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized'),
    DATE_TRUNC('month', r.effective_date)::DATE;

-- ----------------------------------------------------------------------------
-- Analytical SQL View 2: v_vat_summary (Spec Section 3.3 — FR-4.3)
-- Single-pass window query: 1 scan of receipts + 1 index-only scan of receipt_items
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_vat_summary AS
WITH per_receipt_items AS (
    SELECT
        r.id,
        r.user_id,
        COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized') AS category,
        DATE_TRUNC('month', r.effective_date)::DATE AS month,
        r.effective_date::DATE AS receipt_day,
        COALESCE(r.vat_total, 0)::NUMERIC(12, 2) AS hdr_vat,
        COALESCE(r.grand_total, 0)::NUMERIC(12, 2) AS hdr_gross,
        ri.vat_rate,
        ri.line_total,
        BOOL_OR(ri.vat_rate IS NOT NULL) OVER (
            PARTITION BY r.user_id,
                         COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized'),
                         DATE_TRUNC('month', r.effective_date)::DATE,
                         r.effective_date::DATE,
                         r.id
        ) AS has_item_rates,
        ROW_NUMBER() OVER (
            PARTITION BY r.user_id,
                         COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized'),
                         DATE_TRUNC('month', r.effective_date)::DATE,
                         r.effective_date::DATE,
                         r.id
        ) AS rn
    FROM receipts r
    LEFT JOIN receipt_items ri ON ri.receipt_id = r.id
    WHERE r.status IN ('VERIFIED', 'NEEDS_REVIEW')
)
SELECT
    user_id,
    category,
    month,
    receipt_day,
    CASE WHEN has_item_rates THEN COALESCE(vat_rate, -1.00) ELSE -1.00 END::NUMERIC(5, 2) AS vat_rate,
    COALESCE(SUM(
        CASE
            WHEN has_item_rates THEN
                CASE WHEN vat_rate IS NOT NULL
                     THEN ROUND(COALESCE(line_total, 0) * (vat_rate / NULLIF(100.0 + vat_rate, 0)), 2)
                     ELSE 0.00
                END
            ELSE hdr_vat
        END
    ), 0)::NUMERIC(12, 2) AS vat_total,
    COALESCE(SUM(
        CASE WHEN has_item_rates THEN COALESCE(line_total, 0) ELSE hdr_gross END
    ), 0)::NUMERIC(12, 2) AS grand_total,
    COUNT(*) AS entry_count
FROM per_receipt_items
WHERE has_item_rates OR rn = 1
GROUP BY
    user_id,
    category,
    month,
    receipt_day,
    CASE WHEN has_item_rates THEN COALESCE(vat_rate, -1.00) ELSE -1.00 END::NUMERIC(5, 2);
