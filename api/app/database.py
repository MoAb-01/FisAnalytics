"""
FişAnalytics — Layer 2 PostgreSQL 16 Connection Pool, Idempotent High-Load Schema Guard & Hygiene
"""

from __future__ import annotations

import logging
from contextlib import contextmanager
from typing import Iterator

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.config import get_settings

logger = logging.getLogger("api.database")
_pool: ConnectionPool | None = None


def init_pool() -> None:
    global _pool
    if _pool is not None:
        return
    settings = get_settings()
    _pool = ConnectionPool(
        conninfo=settings.database_url,
        min_size=4,
        max_size=32,
        timeout=10.0,
        max_lifetime=1800.0,
        max_idle=300.0,
        open=True,
        kwargs={
            "row_factory": dict_row,
            "options": "-c statement_timeout=15000 -c lock_timeout=5000 -c idle_in_transaction_session_timeout=15000",
        },
    )


def ensure_schema() -> None:
    """
    Idempotently upgrades existing pg_data volumes with `organizations`, `line_order`,
    `effective_date`, high-load covering/trigram indexes, single-pass `v_vat_summary`,
    and performs startup hygiene for stale PROCESSING stubs and expired refresh tokens.
    """
    with get_conn() as conn:
        with conn.transaction():
            conn.execute("SET LOCAL statement_timeout = '120s';")
            conn.execute("SET LOCAL lock_timeout = '30s';")
            conn.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm;")
            conn.execute("ALTER TABLE refresh_tokens SET (fillfactor = 80);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens(expires_at);")
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_refresh_tokens_active_session
                    ON refresh_tokens (user_id, family_id)
                    WHERE revoked_at IS NULL AND rotated_at IS NULL;
                """
            )
            conn.execute(
                """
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
                """
            )
            conn.execute(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_trigger WHERE tgname = 'trg_organizations_updated_at'
                    ) THEN
                        CREATE TRIGGER trg_organizations_updated_at
                            BEFORE UPDATE ON organizations
                            FOR EACH ROW
                            EXECUTE FUNCTION set_updated_at();
                    END IF;
                END $$;
                """
            )
            conn.execute(
                "ALTER TABLE receipt_items ADD COLUMN IF NOT EXISTS line_order INTEGER NOT NULL DEFAULT 0;"
            )
            conn.execute(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1
                        FROM information_schema.columns
                        WHERE table_name = 'receipts' AND column_name = 'effective_date'
                    ) THEN
                        ALTER TABLE receipts
                        ADD COLUMN effective_date TIMESTAMP
                        GENERATED ALWAYS AS (COALESCE(receipt_date, created_at AT TIME ZONE 'UTC')) STORED;
                    END IF;
                END $$;
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_receipts_user_effdate
                    ON receipts (user_id, effective_date DESC, created_at DESC, id DESC);
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_receipts_user_status_effdate
                    ON receipts (user_id, status, effective_date DESC);
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_receipts_analytics_cover
                    ON receipts (user_id, effective_date DESC, LOWER(COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')))
                    INCLUDE (status, subtotal, vat_total, grand_total)
                    WHERE status IN ('VERIFIED', 'NEEDS_REVIEW');
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_receipts_merchant_trgm
                    ON receipts USING GIN (LOWER(merchant_name) gin_trgm_ops);
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt_order
                    ON receipt_items (receipt_id, line_order ASC, id ASC);
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt_vat_cover
                    ON receipt_items (receipt_id) INCLUDE (vat_rate, line_total);
                """
            )
            conn.execute(
                """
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
                """
            )
            conn.execute("DROP VIEW IF EXISTS v_vat_summary;")
            conn.execute(
                """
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
                """
            )

            # Startup hygiene: clear orphaned PROCESSING stubs (>10m) & old expired refresh tokens (>7d)
            stale_proc = conn.execute(
                "DELETE FROM receipts WHERE status = 'PROCESSING' AND updated_at < NOW() - INTERVAL '10 minutes'"
            ).rowcount
            pruned_toks = conn.execute(
                "DELETE FROM refresh_tokens WHERE expires_at < NOW() - INTERVAL '7 days'"
            ).rowcount
            if stale_proc or pruned_toks:
                logger.info(
                    "Startup hygiene: cleared %d stale PROCESSING stub(s), pruned %d expired refresh token(s).",
                    stale_proc,
                    pruned_toks,
                )


def close_pool() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


@contextmanager
def get_conn() -> Iterator[Connection]:
    if _pool is None:
        raise RuntimeError("Database pool has not been initialized.")
    with _pool.connection() as conn:
        yield conn


def ping_db() -> bool:
    try:
        with get_conn() as conn:
            row = conn.execute("SELECT 1 AS ok").fetchone()
            return bool(row and row["ok"] == 1)
    except Exception:
        return False
