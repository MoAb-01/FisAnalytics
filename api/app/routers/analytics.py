"""
FişAnalytics — Layer 2 Spending & Tiered KDV Analytics + Streaming CSV/JSON Exports
Uses SARGable `effective_date` indexes (P1-1), single-pass `v_vat_summary` (P0-6),
and keyset-paginated StreamingResponse exports (<2 MB RAM peak) (P0-5).
"""

from __future__ import annotations

import csv
import io
import json
from collections import defaultdict
from datetime import date
from typing import Any, Dict, Iterator, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.auth import get_current_user
from app.database import get_conn
from app.ratelimit import enforce_rate_limit
from app.schemas import CategorySpendingRow, OverviewMetrics, VatSummaryRow

router = APIRouter(prefix="/api/v1/analytics", tags=["Analytics"])

_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r", "\n")


def _sanitize_csv_text(value: Optional[str]) -> str:
    """Defends against CSV/Excel DDE & formula injection from untrusted OCR or user strings (H-2)."""
    if value is None:
        return ""
    s = str(value).replace("\r", " ").replace("\n", " ")
    if s.lstrip(" \t").startswith(_CSV_FORMULA_PREFIXES):
        return "'" + s
    return s


@router.get("/overview", response_model=OverviewMetrics)
def analytics_overview(
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    category: Optional[str] = Query(default=None),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> OverviewMetrics:
    clauses = ["user_id = %s", "status IN ('VERIFIED', 'NEEDS_REVIEW')"]
    params: List[Any] = [current_user["id"]]

    if date_from:
        clauses.append("effective_date >= %s::timestamp")
        params.append(date_from)
    if date_to:
        clauses.append("effective_date < (%s::date + INTERVAL '1 day')")
        params.append(date_to)
    if category:
        clauses.append("LOWER(COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')) = LOWER(%s)")
        params.append(category.strip())

    where_sql = " AND ".join(clauses)
    with get_conn() as conn:
        row = conn.execute(
            f"""
            SELECT
                COUNT(id) AS receipt_count,
                COUNT(id) FILTER (WHERE status = 'VERIFIED') AS verified_count,
                COUNT(id) FILTER (WHERE status = 'NEEDS_REVIEW') AS needs_review_count,
                COALESCE(SUM(grand_total), 0)::NUMERIC(12, 2) AS total_spent,
                COALESCE(SUM(vat_total), 0)::NUMERIC(12, 2) AS total_vat,
                COALESCE(AVG(grand_total), 0)::NUMERIC(12, 2) AS average_receipt
            FROM receipts
            WHERE {where_sql}
            """,
            params,
        ).fetchone()

    return OverviewMetrics(
        receipt_count=int(row["receipt_count"]),
        verified_count=int(row["verified_count"]),
        needs_review_count=int(row["needs_review_count"]),
        total_spent=float(row["total_spent"]),
        total_vat=float(row["total_vat"]),
        average_receipt=float(row["average_receipt"]),
    )


@router.get("/categories", response_model=List[CategorySpendingRow])
def category_spending(
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    category: Optional[str] = Query(default=None),
    group_by_month: bool = Query(default=False),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[CategorySpendingRow]:
    with get_conn() as conn:
        if date_from is None and date_to is None:
            v_clauses = ["user_id = %s"]
            v_params: List[Any] = [current_user["id"]]
            if category:
                v_clauses.append("LOWER(category) = LOWER(%s)")
                v_params.append(category.strip())
            v_where = " AND ".join(v_clauses)

            if group_by_month:
                rows = conn.execute(
                    f"""
                    SELECT category, month, receipt_count, subtotal_sum, vat_total_sum,
                           grand_total_sum, verified_count, review_count
                    FROM v_category_spending
                    WHERE {v_where}
                    ORDER BY month DESC, grand_total_sum DESC
                    """,
                    v_params,
                ).fetchall()
            else:
                rows = conn.execute(
                    f"""
                    SELECT
                        category,
                        NULL::DATE AS month,
                        SUM(receipt_count)::BIGINT AS receipt_count,
                        COALESCE(SUM(subtotal_sum), 0)::NUMERIC(12, 2) AS subtotal_sum,
                        COALESCE(SUM(vat_total_sum), 0)::NUMERIC(12, 2) AS vat_total_sum,
                        COALESCE(SUM(grand_total_sum), 0)::NUMERIC(12, 2) AS grand_total_sum,
                        SUM(verified_count)::BIGINT AS verified_count,
                        SUM(review_count)::BIGINT AS review_count
                    FROM v_category_spending
                    WHERE {v_where}
                    GROUP BY category
                    ORDER BY grand_total_sum DESC
                    """,
                    v_params,
                ).fetchall()
        else:
            clauses = ["user_id = %s", "status IN ('VERIFIED', 'NEEDS_REVIEW')"]
            params: List[Any] = [current_user["id"]]
            if date_from:
                clauses.append("effective_date >= %s::timestamp")
                params.append(date_from)
            if date_to:
                clauses.append("effective_date < (%s::date + INTERVAL '1 day')")
                params.append(date_to)
            if category:
                clauses.append("LOWER(COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')) = LOWER(%s)")
                params.append(category.strip())
            where_sql = " AND ".join(clauses)

            if group_by_month:
                rows = conn.execute(
                    f"""
                    SELECT
                        COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category,
                        DATE_TRUNC('month', effective_date)::DATE AS month,
                        COUNT(id) AS receipt_count,
                        COALESCE(SUM(subtotal), 0)::NUMERIC(12, 2) AS subtotal_sum,
                        COALESCE(SUM(vat_total), 0)::NUMERIC(12, 2) AS vat_total_sum,
                        COALESCE(SUM(grand_total), 0)::NUMERIC(12, 2) AS grand_total_sum,
                        COUNT(id) FILTER (WHERE status = 'VERIFIED') AS verified_count,
                        COUNT(id) FILTER (WHERE status = 'NEEDS_REVIEW') AS review_count
                    FROM receipts
                    WHERE {where_sql}
                    GROUP BY 1, 2
                    ORDER BY month DESC, grand_total_sum DESC
                    """,
                    params,
                ).fetchall()
            else:
                rows = conn.execute(
                    f"""
                    SELECT
                        COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category,
                        NULL::DATE AS month,
                        COUNT(id) AS receipt_count,
                        COALESCE(SUM(subtotal), 0)::NUMERIC(12, 2) AS subtotal_sum,
                        COALESCE(SUM(vat_total), 0)::NUMERIC(12, 2) AS vat_total_sum,
                        COALESCE(SUM(grand_total), 0)::NUMERIC(12, 2) AS grand_total_sum,
                        COUNT(id) FILTER (WHERE status = 'VERIFIED') AS verified_count,
                        COUNT(id) FILTER (WHERE status = 'NEEDS_REVIEW') AS review_count
                    FROM receipts
                    WHERE {where_sql}
                    GROUP BY 1
                    ORDER BY grand_total_sum DESC
                    """,
                    params,
                ).fetchall()

    return [
        CategorySpendingRow(
            category=r["category"],
            month=r["month"],
            receipt_count=int(r["receipt_count"]),
            subtotal_sum=float(r["subtotal_sum"]),
            vat_total_sum=float(r["vat_total_sum"]),
            grand_total_sum=float(r["grand_total_sum"]),
            verified_count=int(r["verified_count"]),
            review_count=int(r["review_count"]),
        )
        for r in rows
    ]


@router.get("/vat", response_model=List[VatSummaryRow])
def vat_summary(
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    category: Optional[str] = Query(default=None),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[VatSummaryRow]:
    clauses = ["user_id = %s"]
    params: List[Any] = [current_user["id"]]
    if date_from:
        clauses.append("receipt_day >= %s")
        params.append(date_from)
    if date_to:
        clauses.append("receipt_day <= %s")
        params.append(date_to)
    if category:
        clauses.append("LOWER(category) = LOWER(%s)")
        params.append(category.strip())
    where_sql = " AND ".join(clauses)

    with get_conn() as conn:
        rows = conn.execute(
            f"""
            SELECT
                vat_rate,
                COALESCE(SUM(vat_total), 0)::NUMERIC(12, 2) AS vat_total,
                COALESCE(SUM(grand_total), 0)::NUMERIC(12, 2) AS grand_total,
                SUM(entry_count)::BIGINT AS entry_count
            FROM v_vat_summary
            WHERE {where_sql}
            GROUP BY vat_rate
            ORDER BY CASE WHEN vat_rate < 0 THEN 999 ELSE vat_rate END ASC
            """,
            params,
        ).fetchall()

    return [
        VatSummaryRow(
            vat_rate=float(r["vat_rate"]),
            vat_total=float(r["vat_total"]),
            grand_total=float(r["grand_total"]),
            entry_count=int(r["entry_count"]),
        )
        for r in rows
    ]


def _fetch_export_batch(
    where_sql: str,
    base_params: List[Any],
    cursor_dt: Any,
    cursor_id: Any,
    batch_size: int = 500,
):
    keyset = ""
    params = list(base_params)
    if cursor_dt is not None:
        keyset = " AND (effective_date, id) < (%s, %s)"
        params.extend([cursor_dt, cursor_id])
    params.append(batch_size)

    with get_conn() as conn:
        receipts = conn.execute(
            f"""
            SELECT id, effective_date, merchant_name, category, receipt_date, subtotal, vat_total,
                   grand_total, min_confidence, math_check_passed, status, file_hash
            FROM receipts
            WHERE {where_sql}{keyset}
            ORDER BY effective_date DESC, id DESC
            LIMIT %s
            """,
            params,
        ).fetchall()

        items_by_receipt: Dict[Any, List[Dict[str, Any]]] = defaultdict(list)
        if receipts:
            rids = [r["id"] for r in receipts]
            items = conn.execute(
                """
                SELECT receipt_id, description, quantity, unit_price, line_total, vat_rate, confidence
                FROM receipt_items
                WHERE receipt_id = ANY(%s)
                ORDER BY receipt_id, line_order ASC, id ASC
                """,
                (rids,),
            ).fetchall()
            for it in items:
                items_by_receipt[it["receipt_id"]].append(it)
    return receipts, items_by_receipt


def _stream_csv(where_sql: str, base_params: List[Any]) -> Iterator[bytes]:
    buf = io.StringIO()
    writer = csv.writer(buf)
    buf.write("\ufeff")
    writer.writerow(
        [
            "receipt_id",
            "merchant_name",
            "category",
            "receipt_date",
            "status",
            "math_check_passed",
            "min_confidence",
            "subtotal",
            "vat_total",
            "grand_total",
            "item_description",
            "item_quantity",
            "item_unit_price",
            "item_line_total",
            "item_vat_rate",
        ]
    )
    yield buf.getvalue().encode("utf-8")

    cursor_dt, cursor_id = None, None
    batch_size = 500
    while True:
        receipts, items_map = _fetch_export_batch(where_sql, base_params, cursor_dt, cursor_id, batch_size)
        if not receipts:
            break

        buf.seek(0)
        buf.truncate(0)
        for r in receipts:
            r_items = items_map.get(r["id"]) or []
            if not r_items:
                writer.writerow(
                    [
                        str(r["id"]),
                        _sanitize_csv_text(r["merchant_name"]),
                        _sanitize_csv_text(r["category"]),
                        r["receipt_date"].isoformat() if r["receipt_date"] else "",
                        r["status"],
                        r["math_check_passed"],
                        r["min_confidence"] if r["min_confidence"] is not None else "",
                        r["subtotal"] if r["subtotal"] is not None else "",
                        r["vat_total"] if r["vat_total"] is not None else "",
                        r["grand_total"] if r["grand_total"] is not None else "",
                        "",
                        "",
                        "",
                        "",
                        "",
                    ]
                )
            else:
                for it in r_items:
                    writer.writerow(
                        [
                            str(r["id"]),
                            _sanitize_csv_text(r["merchant_name"]),
                            _sanitize_csv_text(r["category"]),
                            r["receipt_date"].isoformat() if r["receipt_date"] else "",
                            r["status"],
                            r["math_check_passed"],
                            r["min_confidence"] if r["min_confidence"] is not None else "",
                            r["subtotal"] if r["subtotal"] is not None else "",
                            r["vat_total"] if r["vat_total"] is not None else "",
                            r["grand_total"] if r["grand_total"] is not None else "",
                            _sanitize_csv_text(it["description"]),
                            it["quantity"] if it["quantity"] is not None else "",
                            it["unit_price"] if it["unit_price"] is not None else "",
                            it["line_total"] if it["line_total"] is not None else "",
                            it["vat_rate"] if it["vat_rate"] is not None else "",
                        ]
                    )
        yield buf.getvalue().encode("utf-8")

        if len(receipts) < batch_size:
            break
        cursor_dt = receipts[-1]["effective_date"]
        cursor_id = receipts[-1]["id"]


def _stream_json(where_sql: str, base_params: List[Any], org_meta: Optional[Dict[str, Any]]) -> Iterator[bytes]:
    header = (
        f'{{"exported_at":{json.dumps(date.today().isoformat())},'
        f'"organization":{json.dumps(org_meta, ensure_ascii=False)},'
        f'"receipts":['
    )
    yield header.encode("utf-8")

    cursor_dt, cursor_id = None, None
    batch_size = 500
    emitted = 0

    while True:
        receipts, items_map = _fetch_export_batch(where_sql, base_params, cursor_dt, cursor_id, batch_size)
        if not receipts:
            break

        chunks: List[str] = []
        for r in receipts:
            obj = {
                "id": str(r["id"]),
                "merchant_name": r["merchant_name"],
                "category": r["category"],
                "receipt_date": r["receipt_date"].isoformat() if r["receipt_date"] else None,
                "subtotal": float(r["subtotal"]) if r["subtotal"] is not None else None,
                "vat_total": float(r["vat_total"]) if r["vat_total"] is not None else None,
                "grand_total": float(r["grand_total"]) if r["grand_total"] is not None else None,
                "min_confidence": float(r["min_confidence"]) if r["min_confidence"] is not None else None,
                "math_check_passed": r["math_check_passed"],
                "status": r["status"],
                "file_hash": r["file_hash"],
                "items": [
                    {
                        "description": it["description"],
                        "quantity": float(it["quantity"]) if it["quantity"] is not None else 1.0,
                        "unit_price": float(it["unit_price"]) if it["unit_price"] is not None else None,
                        "line_total": float(it["line_total"]) if it["line_total"] is not None else None,
                        "vat_rate": float(it["vat_rate"]) if it["vat_rate"] is not None else None,
                        "confidence": float(it["confidence"]) if it["confidence"] is not None else None,
                    }
                    for it in (items_map.get(r["id"]) or [])
                ],
            }
            prefix = "," if emitted > 0 else ""
            chunks.append(prefix + json.dumps(obj, ensure_ascii=False))
            emitted += 1
        yield "".join(chunks).encode("utf-8")

        if len(receipts) < batch_size:
            break
        cursor_dt = receipts[-1]["effective_date"]
        cursor_id = receipts[-1]["id"]

    yield f'],"count":{emitted}}}'.encode("utf-8")


@router.get("/export")
def export_analytics(
    export_format: str = Query(default="csv", alias="format"),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    category: Optional[str] = Query(default=None),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> StreamingResponse:
    """Streams filtered receipts & line items in 500-row keyset batches (<2 MB RAM peak) (P0-5)."""
    enforce_rate_limit(bucket="analytics_export", key=str(current_user["id"]), limit=5, window_seconds=60)

    fmt = export_format.strip().lower()
    if fmt not in ("csv", "json"):
        raise HTTPException(status_code=400, detail="Unsupported format. Use 'csv' or 'json'.")

    clauses = ["user_id = %s", "status IN ('VERIFIED', 'NEEDS_REVIEW')"]
    params: List[Any] = [current_user["id"]]
    if date_from:
        clauses.append("effective_date >= %s::timestamp")
        params.append(date_from)
    if date_to:
        clauses.append("effective_date < (%s::date + INTERVAL '1 day')")
        params.append(date_to)
    if category:
        clauses.append("LOWER(COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')) = LOWER(%s)")
        params.append(category.strip())
    where_sql = " AND ".join(clauses)

    if fmt == "csv":
        return StreamingResponse(
            _stream_csv(where_sql, params),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="fisanalytics-export.csv"'},
        )

    with get_conn() as conn:
        org_row = conn.execute(
            "SELECT organization_name, industry, tax_id FROM organizations ORDER BY created_at ASC LIMIT 1"
        ).fetchone()
    org_meta = (
        {
            "name": org_row["organization_name"],
            "industry": org_row["industry"],
            "tax_id": org_row["tax_id"],
        }
        if org_row
        else None
    )
    return StreamingResponse(
        _stream_json(where_sql, params, org_meta),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="fisanalytics-export.json"'},
    )
