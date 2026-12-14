"""
FişAnalytics — Layer 2 Payload Validation, SHA-256 Deduplication, KDV Math Check,
and Confidence Score Routing (FR-2.1, FR-2.2, FR-2.3, FR-2.4).
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

ALLOWED_SIGNATURES: Tuple[Tuple[bytes, str, str], ...] = (
    (b"\xff\xd8\xff", ".jpg", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", ".png", "image/png"),
    (b"%PDF-", ".pdf", "application/pdf"),
)


@dataclass
class VerificationOutcome:
    math_check_passed: bool
    status: str  # "VERIFIED" or "NEEDS_REVIEW"
    reasons: List[str]
    expected_grand_total: Optional[float]
    delta: Optional[float]


def validate_file_payload(raw_bytes: bytes, max_bytes: int) -> Tuple[str, str]:
    """
    Validates file size and magic bytes strictly (.jpg, .png, .pdf) per FR-2.1.
    Returns (canonical_extension, canonical_mime_type) or raises ValueError.
    """
    if not raw_bytes:
        raise ValueError("Uploaded file is empty.")
    if len(raw_bytes) > max_bytes:
        limit_mb = round(max_bytes / (1024 * 1024), 1)
        raise ValueError(f"File exceeds maximum allowed size of {limit_mb} MB.")

    for magic, ext, mime in ALLOWED_SIGNATURES:
        if raw_bytes.startswith(magic):
            return ext, mime

    raise ValueError("Unsupported file format. Only valid .jpg, .png, and .pdf files are accepted.")


def compute_sha256(raw_bytes: bytes) -> str:
    """Computes lowercase 64-character hex SHA-256 fingerprint (FR-2.2)."""
    return hashlib.sha256(raw_bytes).hexdigest()


def evaluate_receipt_verification(
    *,
    subtotal: Optional[float],
    vat_total: Optional[float],
    grand_total: Optional[float],
    line_items: List[Dict[str, Any]],
    min_confidence: Optional[float],
    confidence_threshold: float,
    math_tolerance: float,
) -> VerificationOutcome:
    """
    Enforces FR-2.3 (KDV & Arithmetic Consistency Verifier) and
    FR-2.4 (Confidence Score Routing: < 0.85 or failed math -> NEEDS_REVIEW).
    """
    reasons: List[str] = []
    math_ok = True
    expected_total: Optional[float] = None
    delta: Optional[float] = None

    if grand_total is None or grand_total <= 0:
        math_ok = False
        reasons.append("Missing or non-positive grand total.")
    else:
        if subtotal is None or vat_total is None:
            math_ok = False
            reasons.append("Subtotal and VAT/KDV total are both required for arithmetic verification.")
        elif subtotal < 0 or vat_total < 0 or vat_total > grand_total:
            math_ok = False
            reasons.append(
                f"Invalid KDV/subtotal range (subtotal={subtotal:.2f}, VAT={vat_total:.2f}, grand={grand_total:.2f})."
            )
        else:
            expected_total = round(subtotal + vat_total, 2)
            delta = round(abs(expected_total - grand_total), 2)
            if delta > math_tolerance:
                math_ok = False
                reasons.append(
                    f"KDV arithmetic mismatch: subtotal ({subtotal:.2f}) + VAT ({vat_total:.2f}) "
                    f"= {expected_total:.2f} != grand total ({grand_total:.2f})."
                )

        # Cross-check line-item totals and tiered KDV calculations when line items are present
        if line_items:
            item_sum = round(sum(float(it.get("line_total") or 0.0) for it in line_items), 2)
            matches_grand = abs(item_sum - grand_total) <= math_tolerance
            matches_sub = subtotal is not None and abs(item_sum - subtotal) <= math_tolerance
            if not (matches_grand or matches_sub):
                math_ok = False
                reasons.append(
                    f"Line item sum ({item_sum:.2f}) does not reconcile with receipt total ({grand_total:.2f})."
                )

            # When every line item carries an explicit KDV rate and line totals are gross (Turkish ÖKC standard),
            # also verify that item-derived KDV matches header vat_total within per-item rounding tolerance.
            if vat_total is not None and all(it.get("vat_rate") is not None for it in line_items):
                if matches_grand:
                    calc_vat = round(
                        sum(
                            float(it.get("line_total") or 0.0)
                            * (float(it["vat_rate"]) / (100.0 + float(it["vat_rate"])))
                            for it in line_items
                        ),
                        2,
                    )
                else:
                    calc_vat = round(
                        sum(
                            float(it.get("line_total") or 0.0) * (float(it["vat_rate"]) / 100.0)
                            for it in line_items
                        ),
                        2,
                    )
                vat_tol = max(math_tolerance, round(0.05 * len(line_items), 2))
                if abs(calc_vat - vat_total) > vat_tol:
                    math_ok = False
                    reasons.append(
                        "Please report any issues you face at: admin@fisanalytics.com"
                    )

    conf_val = float(min_confidence) if min_confidence is not None else 0.0
    if conf_val < confidence_threshold:
        reasons.append(
            f"Minimum field confidence ({conf_val:.2f}) is below threshold ({confidence_threshold:.2f})."
        )

    status = "VERIFIED" if (math_ok and conf_val >= confidence_threshold) else "NEEDS_REVIEW"
    return VerificationOutcome(
        math_check_passed=math_ok,
        status=status,
        reasons=reasons,
        expected_grand_total=expected_total,
        delta=delta,
    )
