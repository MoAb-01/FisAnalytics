"""
FişAnalytics — Layer 2 Receipt Upload, Verification, Inspection & Review Routes
Non-blocking async I/O (P0-1), pooled AI client (P1-3), streaming originals (P1-4),
SARGable `effective_date` index queries (P1-1), and batched `executemany` inserts (P2-1).
"""

from __future__ import annotations

import asyncio
import base64
import logging
from datetime import date, datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID, uuid4

from botocore.exceptions import ClientError
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from app.auth import get_current_user
from app.config import get_settings
from app.database import get_conn
from app.ratelimit import enforce_rate_limit
from app.schemas import (
    ReceiptDetail,
    ReceiptItemSchema,
    ReceiptPatchRequest,
    ReceiptSummary,
)
from app.storage import get_storage
from app.verifier import (
    compute_sha256,
    evaluate_receipt_verification,
    validate_file_payload,
)

logger = logging.getLogger("api.receipts")

router = APIRouter(prefix="/api/v1/receipts", tags=["Receipts"])

_SUMMARY_COLUMNS = (
    "id, file_hash, merchant_name, category, receipt_date, subtotal, vat_total, "
    "grand_total, min_confidence, math_check_passed, status, created_at, updated_at"
)


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _split_field_bboxes_meta(
    raw_jsonb: Any,
) -> Tuple[Dict[str, List[int]], Dict[str, float], List[str], Dict[str, Any], Optional[str]]:
    data = raw_jsonb if isinstance(raw_jsonb, dict) else {}
    boxes: Dict[str, List[int]] = {}
    for k, v in data.items():
        if not k.startswith("_") and isinstance(v, list) and len(v) == 4:
            boxes[k] = [int(x) for x in v]
    confs = {
        k: float(v)
        for k, v in (data.get("_confidences") or {}).items()
        if isinstance(v, (int, float))
    }
    reasons = [str(r) for r in (data.get("_verification_reasons") or [])]
    preprocessing = data.get("_preprocessing") if isinstance(data.get("_preprocessing"), dict) else {}
    preview_key = data.get("_preview_key") if isinstance(data.get("_preview_key"), str) else None
    return boxes, confs, reasons, preprocessing, preview_key


def _pack_field_bboxes_meta(
    boxes: Dict[str, List[int]],
    confidences: Dict[str, float],
    reasons: List[str],
    preprocessing: Dict[str, Any],
    preview_key: Optional[str],
) -> Dict[str, Any]:
    packed: Dict[str, Any] = {k: [int(x) for x in v] for k, v in boxes.items() if isinstance(v, list) and len(v) == 4}
    packed["_confidences"] = confidences
    packed["_verification_reasons"] = reasons
    packed["_preprocessing"] = preprocessing
    if preview_key:
        packed["_preview_key"] = preview_key
    return packed


def _row_to_summary(row: Dict[str, Any]) -> ReceiptSummary:
    return ReceiptSummary(
        id=row["id"],
        file_hash=row["file_hash"],
        merchant_name=row["merchant_name"],
        category=row["category"],
        receipt_date=row["receipt_date"],
        subtotal=float(row["subtotal"]) if row["subtotal"] is not None else None,
        vat_total=float(row["vat_total"]) if row["vat_total"] is not None else None,
        grand_total=float(row["grand_total"]) if row["grand_total"] is not None else None,
        min_confidence=float(row["min_confidence"]) if row["min_confidence"] is not None else None,
        math_check_passed=row["math_check_passed"],
        status=row["status"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_detail(row: Dict[str, Any], items: List[Dict[str, Any]]) -> ReceiptDetail:
    boxes, confs, reasons, preprocessing, _ = _split_field_bboxes_meta(row.get("field_bboxes"))
    item_models = [
        ReceiptItemSchema(
            id=it["id"],
            description=it["description"],
            quantity=float(it["quantity"]) if it["quantity"] is not None else 1.0,
            unit_price=float(it["unit_price"]) if it["unit_price"] is not None else None,
            line_total=float(it["line_total"]) if it["line_total"] is not None else None,
            vat_rate=float(it["vat_rate"]) if it["vat_rate"] is not None else None,
            bbox=it["bbox"] if isinstance(it["bbox"], list) else None,
            confidence=float(it["confidence"]) if it["confidence"] is not None else None,
        )
        for it in items
    ]
    return ReceiptDetail(
        id=row["id"],
        file_hash=row["file_hash"],
        merchant_name=row["merchant_name"],
        category=row["category"],
        receipt_date=row["receipt_date"],
        subtotal=float(row["subtotal"]) if row["subtotal"] is not None else None,
        vat_total=float(row["vat_total"]) if row["vat_total"] is not None else None,
        grand_total=float(row["grand_total"]) if row["grand_total"] is not None else None,
        min_confidence=float(row["min_confidence"]) if row["min_confidence"] is not None else None,
        math_check_passed=row["math_check_passed"],
        status=row["status"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        field_bboxes=boxes,
        field_confidences=confs,
        verification_reasons=reasons,
        preprocessing=preprocessing,
        items=item_models,
    )


def _parse_iso_datetime(val: Optional[str]) -> Optional[datetime]:
    if not val:
        return None
    try:
        return datetime.fromisoformat(val)
    except ValueError:
        return None


def _raise_duplicate_conflict(existing: Dict[str, Any]) -> None:
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail={
            "code": "DUPLICATE_RECEIPT",
            "message": "This exact receipt file has already been uploaded (SHA-256 match).",
            "existing_receipt_id": str(existing["id"]),
            "merchant_name": existing.get("merchant_name"),
            "status": existing.get("status"),
        },
    )


# --- Synchronous DB/Storage Helpers Offloaded via asyncio.to_thread in upload_receipt (P0-1) ---

def _prepare_upload_sync(
    user_id: UUID,
    raw_bytes: bytes,
    ext: str,
    canonical_mime: str,
) -> Tuple[Optional[Dict[str, Any]], Optional[UUID], Optional[str], str]:
    file_hash = compute_sha256(raw_bytes)
    storage = get_storage()

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id, merchant_name, status, created_at FROM receipts WHERE user_id = %s AND file_hash = %s",
            (user_id, file_hash),
        ).fetchone()
        if existing:
            return existing, None, None, file_hash

    receipt_id = uuid4()
    orig_key = f"originals/{user_id}/{receipt_id}{ext}"
    image_uri = storage.put_bytes(orig_key, raw_bytes, canonical_mime)

    try:
        with get_conn() as conn:
            with conn.transaction():
                conn.execute(
                    """
                    INSERT INTO receipts (id, user_id, file_hash, image_uri, status)
                    VALUES (%s, %s, %s, %s, 'PROCESSING')
                    """,
                    (receipt_id, user_id, file_hash, image_uri),
                )
    except UniqueViolation:
        storage.delete_object(orig_key)
        with get_conn() as conn:
            existing = conn.execute(
                "SELECT id, merchant_name, status FROM receipts WHERE user_id = %s AND file_hash = %s",
                (user_id, file_hash),
            ).fetchone()
        return existing or {"id": str(receipt_id)}, None, None, file_hash

    return None, receipt_id, orig_key, file_hash


def _finalize_upload_sync(
    user_id: UUID,
    receipt_id: UUID,
    ai_data: Dict[str, Any],
    confidence_threshold: float,
    math_tolerance: float,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]], Optional[str]]:
    storage = get_storage()
    preview_key: Optional[str] = None
    preview_b64 = ai_data.get("preview_jpeg_b64")
    if isinstance(preview_b64, str) and preview_b64:
        preview_bytes = base64.b64decode(preview_b64)
        preview_key = f"previews/{user_id}/{receipt_id}.jpg"
        storage.put_bytes(preview_key, preview_bytes, "image/jpeg")

    line_items = ai_data.get("line_items") or []
    outcome = evaluate_receipt_verification(
        subtotal=ai_data.get("subtotal"),
        vat_total=ai_data.get("vat_total"),
        grand_total=ai_data.get("grand_total"),
        line_items=line_items,
        min_confidence=ai_data.get("min_confidence"),
        confidence_threshold=confidence_threshold,
        math_tolerance=math_tolerance,
    )

    packed_bboxes = _pack_field_bboxes_meta(
        boxes=ai_data.get("field_bboxes") or {},
        confidences=ai_data.get("field_confidences") or {},
        reasons=outcome.reasons,
        preprocessing=ai_data.get("preprocessing") or {},
        preview_key=preview_key,
    )
    receipt_dt = _parse_iso_datetime(ai_data.get("receipt_date"))

    with get_conn() as conn:
        with conn.transaction():
            updated_row = conn.execute(
                """
                UPDATE receipts
                SET merchant_name = %s,
                    category = %s,
                    receipt_date = %s,
                    subtotal = %s,
                    vat_total = %s,
                    grand_total = %s,
                    min_confidence = %s,
                    math_check_passed = %s,
                    status = %s,
                    field_bboxes = %s
                WHERE id = %s
                RETURNING *
                """,
                (
                    ai_data.get("merchant_name"),
                    ai_data.get("category") or "Other",
                    receipt_dt,
                    ai_data.get("subtotal"),
                    ai_data.get("vat_total"),
                    ai_data.get("grand_total"),
                    ai_data.get("min_confidence"),
                    outcome.math_check_passed,
                    outcome.status,
                    Jsonb(packed_bboxes),
                    receipt_id,
                ),
            ).fetchone()

            if line_items:
                with conn.cursor() as cur:
                    cur.executemany(
                        """
                        INSERT INTO receipt_items (
                            receipt_id, line_order, description, quantity, unit_price, line_total, vat_rate, bbox, confidence
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        [
                            (
                                receipt_id,
                                idx,
                                it.get("description"),
                                it.get("quantity", 1.0),
                                it.get("unit_price"),
                                it.get("line_total"),
                                it.get("vat_rate"),
                                Jsonb(it["bbox"]) if it.get("bbox") is not None else None,
                                it.get("confidence"),
                            )
                            for idx, it in enumerate(line_items)
                        ],
                    )
            saved_items = conn.execute(
                "SELECT * FROM receipt_items WHERE receipt_id = %s ORDER BY line_order ASC, id ASC",
                (receipt_id,),
            ).fetchall()

    return updated_row, saved_items, preview_key


def _rollback_upload_sync(receipt_id: UUID, orig_key: str, preview_key: Optional[str]) -> None:
    storage = get_storage()
    try:
        with get_conn() as conn:
            with conn.transaction():
                conn.execute("DELETE FROM receipts WHERE id = %s", (receipt_id,))
    except Exception:
        pass
    storage.delete_object(orig_key)
    if preview_key:
        storage.delete_object(preview_key)


@router.post("/upload", response_model=ReceiptDetail, status_code=status.HTTP_201_CREATED)
async def upload_receipt(
    request: Request,
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> ReceiptDetail:
    settings = get_settings()
    enforce_rate_limit(bucket="receipt_upload", key=str(current_user["id"]), limit=20, window_seconds=60)

    raw_bytes = await file.read(settings.max_upload_bytes + 1)
    await file.close()

    try:
        ext, canonical_mime = validate_file_payload(raw_bytes, settings.max_upload_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    user_id = current_user["id"]
    existing, receipt_id, orig_key, _ = await asyncio.to_thread(
        _prepare_upload_sync, user_id, raw_bytes, ext, canonical_mime
    )
    if existing is not None or receipt_id is None or orig_key is None:
        _raise_duplicate_conflict(existing or {"id": ""})

    preview_key: Optional[str] = None
    ai_client_error: Optional[str] = None
    busy_retry_after: Optional[str] = None

    try:
        ai_headers = {}
        if settings.ai_internal_secret:
            ai_headers["X-Internal-Secret"] = settings.ai_internal_secret

        ai_resp = await request.app.state.ai_client.post(
            "/internal/extract",
            headers=ai_headers,
            files={"file": (f"receipt{ext}", raw_bytes, canonical_mime)},
        )
        # Release upload payload reference immediately after HTTP send (P1-4)
        raw_bytes = b""

        if ai_resp.status_code == 400:
            ai_client_error = "Uploaded document could not be decoded or exceeds safe pixel dimensions."
            raise ValueError(ai_client_error)
        if ai_resp.status_code == 503:
            busy_retry_after = ai_resp.headers.get("Retry-After", "10")
            raise RuntimeError("AI Engine busy")
        if ai_resp.status_code != 200:
            raise RuntimeError(f"AI Engine returned HTTP {ai_resp.status_code}")

        ai_data = ai_resp.json()
        updated_row, saved_items, preview_key = await asyncio.to_thread(
            _finalize_upload_sync,
            user_id,
            receipt_id,
            ai_data,
            settings.confidence_threshold,
            settings.math_tolerance,
        )
    except Exception as exc:
        logger.exception("Receipt processing pipeline failed for %s", receipt_id)
        await asyncio.to_thread(_rollback_upload_sync, receipt_id, orig_key, preview_key)
        if ai_client_error:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=ai_client_error) from exc
        if busy_retry_after:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI extraction queue is temporarily busy. Please retry in a few seconds.",
                headers={"Retry-After": busy_retry_after},
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Receipt extraction service is temporarily unavailable. Please retry.",
        ) from exc

    return _row_to_detail(updated_row, saved_items)


@router.get("", response_model=List[ReceiptSummary])
def list_receipts(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> List[ReceiptSummary]:
    clauses = ["user_id = %s"]
    params: List[Any] = [current_user["id"]]

    if status_filter:
        clauses.append("status = %s")
        params.append(status_filter.upper())
    else:
        clauses.append("status != 'PROCESSING'")
    if category:
        clauses.append("LOWER(COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')) = LOWER(%s)")
        params.append(category.strip())
    if date_from:
        clauses.append("effective_date >= %s::timestamp")
        params.append(date_from)
    if date_to:
        clauses.append("effective_date < (%s::date + INTERVAL '1 day')")
        params.append(date_to)
    if search:
        clauses.append("LOWER(COALESCE(merchant_name, '')) LIKE LOWER(%s) ESCAPE '\\'")
        params.append(f"%{_escape_like(search.strip())}%")

    where_sql = " AND ".join(clauses)
    params.extend([limit, offset])

    with get_conn() as conn:
        rows = conn.execute(
            f"""
            SELECT {_SUMMARY_COLUMNS}
            FROM receipts
            WHERE {where_sql}
            ORDER BY effective_date DESC, created_at DESC, id DESC
            LIMIT %s OFFSET %s
            """,
            params,
        ).fetchall()
    return [_row_to_summary(r) for r in rows]


@router.get("/{receipt_id}", response_model=ReceiptDetail)
def get_receipt(
    receipt_id: UUID,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> ReceiptDetail:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM receipts WHERE id = %s AND user_id = %s",
            (receipt_id, current_user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Receipt not found.")
        items = conn.execute(
            "SELECT * FROM receipt_items WHERE receipt_id = %s ORDER BY line_order ASC, id ASC",
            (receipt_id,),
        ).fetchall()
    return _row_to_detail(row, items)


@router.get("/{receipt_id}/image")
def get_receipt_preview_image(
    receipt_id: UUID,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Response:
    storage = get_storage()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT image_uri, field_bboxes FROM receipts WHERE id = %s AND user_id = %s",
            (receipt_id, current_user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Receipt not found.")

    _, _, _, _, preview_key = _split_field_bboxes_meta(row.get("field_bboxes"))
    orig_key = storage.key_from_uri(row["image_uri"])
    key = preview_key or orig_key
    try:
        data, ctype = storage.get_bytes(key)
    except ClientError:
        try:
            data, ctype = storage.get_bytes(orig_key)
        except ClientError as exc:
            raise HTTPException(status_code=404, detail="Receipt image object missing in storage.") from exc

    return Response(
        content=data,
        media_type=ctype,
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get("/{receipt_id}/original")
def get_receipt_original_file(
    receipt_id: UUID,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> StreamingResponse:
    """Streams immutable raw original directly from MinIO in 64 KB chunks without RAM spikes (P1-4)."""
    storage = get_storage()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT image_uri FROM receipts WHERE id = %s AND user_id = %s",
            (receipt_id, current_user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Receipt not found.")

    orig_key = storage.key_from_uri(row["image_uri"])
    ext = Path(orig_key).suffix or ".bin"
    try:
        stream_iter, ctype = storage.open_stream(orig_key)
    except ClientError as exc:
        raise HTTPException(status_code=404, detail="Original receipt file missing in storage.") from exc

    return StreamingResponse(
        stream_iter,
        media_type=ctype,
        headers={
            "Cache-Control": "private, max-age=300",
            "Content-Disposition": f'attachment; filename="receipt-{str(receipt_id)[:8]}{ext}"',
        },
    )


@router.patch("/{receipt_id}", response_model=ReceiptDetail)
def update_receipt(
    receipt_id: UUID,
    payload: ReceiptPatchRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> ReceiptDetail:
    settings = get_settings()

    with get_conn() as conn:
        with conn.transaction():
            existing = conn.execute(
                "SELECT * FROM receipts WHERE id = %s AND user_id = %s FOR UPDATE",
                (receipt_id, current_user["id"]),
            ).fetchone()
            if not existing:
                raise HTTPException(status_code=404, detail="Receipt not found.")

            existing_items = conn.execute(
                "SELECT * FROM receipt_items WHERE receipt_id = %s ORDER BY line_order ASC, id ASC",
                (receipt_id,),
            ).fetchall()

            merchant_name = (
                payload.merchant_name.strip()
                if payload.merchant_name is not None
                else existing["merchant_name"]
            )
            category = (
                payload.category.strip()
                if payload.category is not None
                else existing["category"]
            )
            receipt_date = (
                payload.receipt_date
                if payload.receipt_date is not None
                else existing["receipt_date"]
            )
            subtotal = (
                payload.subtotal
                if payload.subtotal is not None
                else (float(existing["subtotal"]) if existing["subtotal"] is not None else None)
            )
            vat_total = (
                payload.vat_total
                if payload.vat_total is not None
                else (float(existing["vat_total"]) if existing["vat_total"] is not None else None)
            )
            grand_total = (
                payload.grand_total
                if payload.grand_total is not None
                else (float(existing["grand_total"]) if existing["grand_total"] is not None else None)
            )

            items_for_math = (
                [it.model_dump() for it in payload.items]
                if payload.items is not None
                else existing_items
            )

            effective_conf = 1.0 if payload.mark_verified else float(existing["min_confidence"] or 0.0)
            outcome = evaluate_receipt_verification(
                subtotal=subtotal,
                vat_total=vat_total,
                grand_total=grand_total,
                line_items=items_for_math,
                min_confidence=effective_conf,
                confidence_threshold=settings.confidence_threshold,
                math_tolerance=settings.math_tolerance,
            )

            new_status = outcome.status
            boxes, confs, _, preprocessing, preview_key = _split_field_bboxes_meta(
                existing.get("field_bboxes")
            )
            if payload.mark_verified:
                confs = {k: 1.0 for k in confs} if confs else {}
            packed = _pack_field_bboxes_meta(
                boxes=boxes,
                confidences=confs,
                reasons=outcome.reasons,
                preprocessing=preprocessing,
                preview_key=preview_key,
            )

            updated_row = conn.execute(
                """
                UPDATE receipts
                SET merchant_name = %s,
                    category = %s,
                    receipt_date = %s,
                    subtotal = %s,
                    vat_total = %s,
                    grand_total = %s,
                    min_confidence = %s,
                    math_check_passed = %s,
                    status = %s,
                    field_bboxes = %s
                WHERE id = %s
                RETURNING *
                """,
                (
                    merchant_name,
                    category,
                    receipt_date,
                    subtotal,
                    vat_total,
                    grand_total,
                    effective_conf,
                    outcome.math_check_passed,
                    new_status,
                    Jsonb(packed),
                    receipt_id,
                ),
            ).fetchone()

            if payload.items is not None:
                conn.execute("DELETE FROM receipt_items WHERE receipt_id = %s", (receipt_id,))
                if payload.items:
                    with conn.cursor() as cur:
                        cur.executemany(
                            """
                            INSERT INTO receipt_items (
                                receipt_id, line_order, description, quantity, unit_price, line_total, vat_rate, bbox, confidence
                            )
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                            """,
                            [
                                (
                                    receipt_id,
                                    idx,
                                    it.description.strip(),
                                    it.quantity,
                                    it.unit_price if it.unit_price is not None else it.line_total,
                                    it.line_total,
                                    it.vat_rate,
                                    Jsonb(it.bbox) if it.bbox is not None else None,
                                    1.0 if payload.mark_verified else it.confidence,
                                )
                                for idx, it in enumerate(payload.items)
                            ],
                        )
                saved_items = conn.execute(
                    "SELECT * FROM receipt_items WHERE receipt_id = %s ORDER BY line_order ASC, id ASC",
                    (receipt_id,),
                ).fetchall()
            else:
                saved_items = existing_items

    return _row_to_detail(updated_row, saved_items)


@router.delete("/{receipt_id}", status_code=status.HTTP_200_OK)
def delete_receipt(
    receipt_id: UUID,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    storage = get_storage()
    with get_conn() as conn:
        with conn.transaction():
            row = conn.execute(
                """
                DELETE FROM receipts
                WHERE id = %s AND user_id = %s
                RETURNING id, image_uri, field_bboxes
                """,
                (receipt_id, current_user["id"]),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Receipt not found.")

    _, _, _, _, preview_key = _split_field_bboxes_meta(row.get("field_bboxes"))
    storage.delete_object(storage.key_from_uri(row["image_uri"]))
    if preview_key:
        storage.delete_object(preview_key)

    return {"status": "deleted", "id": str(row["id"])}
