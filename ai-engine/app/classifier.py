"""
FişAnalytics — Layer 3 Multimodal Entity Classifier (FR-3.3)
Runs quantized ONNX INT8 LayoutLMv3 token classification over multimodal inputs
(text tokens + [0, 1000] 2D bounding boxes + 224x224 visual patches), fused with
Turkish retail receipt normalization (KDV rates, dates, merchants, line items).

Strictly decoupled from Layer 2/4 database and UI schemas.
"""

from __future__ import annotations

import json
import logging
import os
import re
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import onnxruntime as ort
from PIL import Image
from transformers import AutoProcessor

from app.ocr import OcrToken

logger = logging.getLogger("ai_engine.classifier")

MODEL_DIR = Path(os.getenv("MODEL_DIR", "/models"))
ONNX_INT8_PATH = MODEL_DIR / "layoutlmv3_int8.onnx"
PROCESSOR_DIR = MODEL_DIR / "processor"
META_PATH = MODEL_DIR / "model_meta.json"

# Regex patterns for Turkish & international receipt values
PRICE_RE = re.compile(r"^[*\-₺$€]?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})\s*[₺TL€$]?$", re.IGNORECASE)
PRICE_INLINE_RE = re.compile(r"[*\-₺$€]?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})(?!\d|[.,]\d)")
VAT_RATE_RE = re.compile(
    r"%\s*(20|18|10|8|1)(?!\d)|\bKDV\s*%?\s*(20|18|10|8|1)(?!\d)",
    re.IGNORECASE,
)
VAT_RATE_SUFFIX_RE = re.compile(r"(?<!\d)(20|18|10|8|1)\s*%(?!\d)")
DATE_RE = re.compile(
    r"(?<!\d)(\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{2})(?!\d)"
)
TIME_RE = re.compile(r"(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?!\d)")
POS_WORD_RE = re.compile(r"\bPOS\b")


def _tr_upper(text: str) -> str:
    """Normalizes Turkish dotted/dotless I/İ/ı/i cleanly so case-insensitive matching never fails."""
    if not text:
        return ""
    return (
        text.replace("İ", "I")
        .replace("ı", "I")
        .replace("i", "I")
        .upper()
    )


CATEGORY_KEYWORDS = {
    "Grocery": [_tr_upper(w) for w in ["MARKET", "SÜPERMARKET", "SUPERMARKET", "MİGROS", "MIGROS", "BİM", "BIM", "A101", "ŞOK", "SOK", "CARREFOUR", "GIDA", "BAKKAL", "MANAV"]],
    "Fuel": [_tr_upper(w) for w in ["PETROL", "OPET", "SHELL", "BP", "PO ", "TOTAL", "AKARYAKIT", "BENZİN", "MOTORİN", "LPG"]],
    "Dining": [_tr_upper(w) for w in ["RESTORAN", "LOKANTA", "CAFE", "KAFE", "COFFEE", "STARBUCKS", "KAHVE", "BURGER", "PIZZA", "FIRIN", "PASTA", "YEMEK", "KEBAP", "DÖNER"]],
    "Pharmacy": [_tr_upper(w) for w in ["ECZANE", "PHARMACY", "SAĞLIK", "MEDİKAL", "İLAÇ"]],
    "Transport": [_tr_upper(w) for w in ["TAKSİ", "UBER", "BİLET", "HAVAYOL", "THY", "PEGASUS", "OTOPARK", "HGS", "OGS", "METRO", "TREN"]],
    "Retail": [_tr_upper(w) for w in ["GİYİM", "MAĞAZA", "TEKSTİL", "TEKNOLOJİ", "ELEKTRONİK", "KİTAP", "KIRTASİYE", "ZARA", "LCW", "DECATHLON", "IKEA", "TEKNOSA", "MEDIAMARKT"]],
}

NON_ITEM_KEYWORDS = tuple(
    _tr_upper(w)
    for w in (
        "TOPLAM",
        "GENEL",
        "TOPKDV",
        "TOP KDV",
        "TOPLAM KDV",
        "KDV TOPLAM",
        "KDV TUTARI",
        "ARA TOP",
        "ARATOP",
        "SUBTOTAL",
        "SUB TOTAL",
        "MATRAH",
        "TOTAL",
        "TAX",
        "NAKİT",
        "NAKIT",
        "KREDİ",
        "KREDI",
        "KART",
        "CARD",
        "PARA ÜSTÜ",
        "PARA USTU",
        "FİŞ NO",
        "FIS NO",
        "TARİH",
        "TARIH",
        "SAAT",
        "V.D.",
        "VD ",
        "VN ",
        "VKN",
        "MERSİS",
        "TEL:",
        "TEŞEKKÜR",
        "TESEKKUR",
        "BİLGİ FİŞİ",
        "EKÜ",
        "Z NO",
    )
)


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


def _parse_money(text: str) -> Optional[float]:
    if not text or DATE_RE.search(text):
        return None
    m = PRICE_INLINE_RE.search(text.replace(" ", ""))
    if not m:
        return None
    raw = m.group(1)
    # Normalize Turkish/EU (1.249,60 or 470,50) and US (1,249.60 or 470.50) formats
    if "," in raw and "." in raw:
        if raw.rfind(",") > raw.rfind("."):
            raw = raw.replace(".", "").replace(",", ".")
        else:
            raw = raw.replace(",", "")
    elif "," in raw:
        raw = raw.replace(",", ".")
    try:
        val = round(float(raw), 2)
        return val if 0.0 <= val < 10_000_000.0 else None
    except ValueError:
        return None


def _merge_bboxes(boxes: List[List[int]]) -> List[int]:
    if not boxes:
        return [0, 0, 0, 0]
    return [
        min(b[0] for b in boxes),
        min(b[1] for b in boxes),
        max(b[2] for b in boxes),
        max(b[3] for b in boxes),
    ]


def _parse_receipt_date(text: str, extra_time_text: str = "") -> Optional[str]:
    m_time = TIME_RE.search(text) or TIME_RE.search(extra_time_text)
    time_str = f"{m_time.group(1).zfill(2)}:{m_time.group(2)}:{m_time.group(3) or '00'}" if m_time else "00:00:00"

    # Also handle glued OCR date+time like "04.12.202617:14" by inserting a space before HH:MM
    cleaned = re.sub(r"(\d{4})([01]?\d:[0-5]\d)", r"\1 \2", text)
    if not m_time:
        m_time = TIME_RE.search(cleaned)
        if m_time:
            time_str = f"{m_time.group(1).zfill(2)}:{m_time.group(2)}:{m_time.group(3) or '00'}"

    for m_date in DATE_RE.finditer(cleaned):
        date_str = m_date.group(1).replace("/", ".").replace("-", ".")
        for fmt in ("%d.%m.%Y", "%Y.%m.%d", "%d.%m.%y"):
            try:
                dt = datetime.strptime(date_str, fmt)
                if 2000 <= dt.year <= 2035:
                    return f"{dt.strftime('%Y-%m-%d')}T{time_str}"
            except ValueError:
                continue
    return None


def _infer_category(merchant: str, full_text: str) -> str:
    haystack = _tr_upper(f"{merchant} {full_text}")
    for cat, kws in CATEGORY_KEYWORDS.items():
        if any(kw in haystack for kw in kws):
            return cat
    return "Other"


class LayoutLMv3OnnxClassifier:
    def __init__(self) -> None:
        if not ONNX_INT8_PATH.exists():
            raise FileNotFoundError(
                f"Quantized ONNX INT8 model missing at {ONNX_INT8_PATH}. Run scripts/prepare_model.py first."
            )
        self.meta: Dict[str, Any] = json.loads(META_PATH.read_text(encoding="utf-8"))
        self.id2label: Dict[int, str] = {int(k): v for k, v in self.meta["id2label"].items()}
        self.processor = AutoProcessor.from_pretrained(str(PROCESSOR_DIR), apply_ocr=False)

        sess_opts = ort.SessionOptions()
        sess_opts.intra_op_num_threads = max(1, int(os.getenv("ORT_INTRA_OP_THREADS", "2")))
        sess_opts.inter_op_num_threads = 1
        sess_opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
        sess_opts.add_session_config_entry("session.inter_op.allow_spinning", "0")
        sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC

        logger.info("Loading ONNX INT8 LayoutLMv3 session from %s ...", ONNX_INT8_PATH)
        self.session = ort.InferenceSession(
            str(ONNX_INT8_PATH),
            sess_options=sess_opts,
            providers=["CPUExecutionProvider"],
        )
        logger.info(
            "ONNX INT8 LayoutLMv3 loaded (%s, %.2f MB, %d labels).",
            self.meta.get("model_id"),
            self.meta.get("size_mb", 0),
            len(self.id2label),
        )

    def _run_onnx_tokens(
        self, image_rgb: np.ndarray, tokens: List[OcrToken]
    ) -> List[Dict[str, Any]]:
        """Executes multimodal ONNX INT8 LayoutLMv3 inference and maps logits back to OCR words."""
        if not tokens:
            return []

        # Respect LayoutLMv3 512 token context safely (reserve room for subwords + image patches)
        capped_tokens = tokens[:260]
        words = [t.text for t in capped_tokens]
        boxes = [t.bbox for t in capped_tokens]
        pil_img = Image.fromarray(image_rgb)

        encoding = self.processor(
            pil_img,
            words,
            boxes=boxes,
            return_tensors="np",
            truncation=True,
            max_length=512,
        )

        # Retrieve word_ids alignment from the underlying fast tokenizer
        word_ids = encoding.word_ids(batch_index=0)

        ort_inputs = {
            "input_ids": encoding["input_ids"].astype(np.int64),
            "attention_mask": encoding["attention_mask"].astype(np.int64),
            "bbox": encoding["bbox"].astype(np.int64),
            "pixel_values": encoding["pixel_values"].astype(np.float32),
        }
        logits = self.session.run(["logits"], ort_inputs)[0][0]  # [seq_len, num_labels]
        probs = _softmax(logits)

        # Aggregate first-subword probabilities per OCR word
        word_preds: Dict[int, Tuple[str, float]] = {}
        seq_len = min(len(word_ids), probs.shape[0])
        for idx in range(seq_len):
            wid = word_ids[idx]
            if wid is None or wid in word_preds or wid >= len(capped_tokens):
                continue
            label_id = int(np.argmax(probs[idx]))
            label_name = self.id2label.get(label_id, "O")
            prob = float(probs[idx, label_id])
            word_preds[wid] = (label_name, prob)

        enriched: List[Dict[str, Any]] = []
        for idx, tok in enumerate(capped_tokens):
            label, ml_prob = word_preds.get(idx, ("O", tok.confidence))
            # Blend OCR confidence with LayoutLMv3 token probability for calibrated field confidence
            blended_conf = round(float(0.55 * tok.confidence + 0.45 * ml_prob), 4)
            enriched.append(
                {
                    "text": tok.text,
                    "bbox": tok.bbox,
                    "ocr_confidence": tok.confidence,
                    "ml_label": label,
                    "ml_confidence": round(ml_prob, 4),
                    "confidence": blended_conf,
                    "line_index": tok.line_index,
                }
            )
        # Preserve trailing tokens beyond LayoutLMv3's 260-word window so bottom summary rows are never lost
        for tok in tokens[260:]:
            enriched.append(
                {
                    "text": tok.text,
                    "bbox": tok.bbox,
                    "ocr_confidence": tok.confidence,
                    "ml_label": "O",
                    "ml_confidence": tok.confidence,
                    "confidence": tok.confidence,
                    "line_index": tok.line_index,
                }
            )
        return enriched

    def classify(
        self, image_rgb: np.ndarray, tokens: List[OcrToken], *, include_tokens: bool = False
    ) -> Dict[str, Any]:
        """Produces decoupled structured receipt entities + normalized [0, 1000] 2D bounding boxes."""
        annotated = self._run_onnx_tokens(image_rgb, tokens)

        # Group annotated tokens by visual reading row
        rows_map: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for tok in annotated:
            rows_map[tok["line_index"]].append(tok)
        ordered_rows = [rows_map[k] for k in sorted(rows_map.keys())]

        field_bboxes: Dict[str, List[int]] = {}
        field_confidences: Dict[str, float] = {}

        # 1. Merchant Name (prefer corporate/brand row in top header, skipping e-Arşiv boilerplate & street addresses)
        merchant_name: Optional[str] = None
        _merchant_skip = (
            "FIS NO", "FİŞ NO", "TARIH", "SAAT", "BELGE NO", "ETTN",
            "ARSIV", "AROLV", "ARGTU", "FATURA", "E-ARSIV", "E-FATURA", "MALI DEGER", "MGZ ADI", "MGZ KODU",
        )
        _address_markers = ("MH.", "MAH.", "SK.", "SOK.", "CAD.", "BLV.", "NO:", "N:1", "N1A")
        _corp_markers = ("A.S", "LTD", "STI", "TIC", "MARKET", "MAGAZA", "GIDA", "PETROL", "ECZANE", "CAFE", "RESTORAN")

        header_candidates: List[Tuple[int, List[Dict[str, Any]], str]] = []
        for idx, row in enumerate(ordered_rows[:8]):
            row_text = " ".join(t["text"] for t in row).strip()
            if len(row_text) < 3:
                continue
            row_norm = _tr_upper(row_text)
            if DATE_RE.search(row_text) or any(k in row_norm for k in _merchant_skip):
                continue
            if re.search(r"\d{10,11}", row_text):
                continue
            if _parse_money(row_text) is not None and len(row) == 1:
                continue
            score = 0
            if any(c in row_norm for c in _corp_markers):
                score += 10
            if any(a in row_norm for a in _address_markers):
                score -= 5
            header_candidates.append((score - idx, row, row_text))

        if header_candidates:
            header_candidates.sort(key=lambda item: item[0], reverse=True)
            _, best_row, best_text = header_candidates[0]
            merchant_name = best_text[:255]
            field_bboxes["merchant_name"] = _merge_bboxes([t["bbox"] for t in best_row])
            field_confidences["merchant_name"] = round(
                float(np.mean([t["ocr_confidence"] for t in best_row])), 4
            )

        # 2. Receipt Date & Time (also checks adjacent row for standalone SAAT: line)
        receipt_date: Optional[str] = None
        for row_idx, row in enumerate(ordered_rows):
            row_text = " ".join(t["text"] for t in row)
            next_text = " ".join(t["text"] for t in ordered_rows[row_idx + 1]) if row_idx + 1 < len(ordered_rows) else ""
            parsed = _parse_receipt_date(row_text, extra_time_text=next_text)
            if parsed:
                receipt_date = parsed
                date_tokens = [t for t in row if DATE_RE.search(t["text"]) or TIME_RE.search(t["text"])] or row
                field_bboxes["receipt_date"] = _merge_bboxes([t["bbox"] for t in date_tokens])
                field_confidences["receipt_date"] = round(
                    float(np.mean([t["ocr_confidence"] for t in date_tokens])), 4
                )
                break

        # 3. ONNX LayoutLMv3 entity candidates for Total, VAT/KDV, and Subtotal
        ml_totals = [t for t in annotated if "TOTAL.TOTAL_PRICE" in t["ml_label"] and _parse_money(t["text"]) is not None]
        ml_taxes = [t for t in annotated if "SUB_TOTAL.TAX_PRICE" in t["ml_label"] and _parse_money(t["text"]) is not None]
        ml_subtotals = [t for t in annotated if "SUB_TOTAL.SUBTOTAL_PRICE" in t["ml_label"] and _parse_money(t["text"]) is not None]

        vat_total: Optional[float] = None
        grand_total: Optional[float] = None
        subtotal: Optional[float] = None

        # Match Turkish e-Arşiv net subtotal, KDV/VAT, and payable grand total cleanly
        net_subtotal_locked = False
        payable_total_locked = False
        for row in reversed(ordered_rows):
            row_upper = _tr_upper(" ".join(t["text"] for t in row))
            money_tokens = [t for t in row if _parse_money(t["text"]) is not None]
            if not money_tokens:
                continue
            val_tok = money_tokens[-1]
            val = _parse_money(val_tok["text"])
            if val is None:
                continue

            if any(k in row_upper for k in ("MAL/HIZMET", "MAL HIZMET", "HIZMET TOPLAM", "KDV HARIC", "MATRAH")):
                if not net_subtotal_locked:
                    subtotal = val
                    net_subtotal_locked = True
                    field_bboxes["subtotal"] = _merge_bboxes([t["bbox"] for t in row])
                    field_confidences["subtotal"] = val_tok["confidence"]
            elif any(k in row_upper for k in ("ODENECEK TUTAR", "ODENECEK", "VERGILER DAHIL")):
                if not payable_total_locked:
                    grand_total = val
                    payable_total_locked = True
                    field_bboxes["grand_total"] = _merge_bboxes([t["bbox"] for t in row])
                    field_confidences["grand_total"] = val_tok["confidence"]
            elif subtotal is None and any(k in row_upper for k in ("ARA TOPLAM", "ARATOPLAM", "SUBTOTAL", "SUB TOTAL")):
                subtotal = val
                field_bboxes["subtotal"] = _merge_bboxes([t["bbox"] for t in row])
                field_confidences["subtotal"] = val_tok["confidence"]
            elif vat_total is None and (
                any(k in row_upper for k in ("TOPKDV", "TOP KDV", "TOPLAM KDV", "KDV TOPLAM", "KDV TUTARI", "TAX", "VAT"))
                or (row_upper.startswith("KDV") and "TOPLAM" not in row_upper and "DAHIL" not in row_upper)
            ):
                vat_total = val
                field_bboxes["vat_total"] = _merge_bboxes([t["bbox"] for t in row])
                field_confidences["vat_total"] = val_tok["confidence"]
            elif grand_total is None and (
                any(k in row_upper for k in ("KDV DAHIL TOPLAM", "GENEL TOPLAM", "GRAND TOTAL", "TOPLAM", "TOTAL"))
                and not any(
                    ex in row_upper
                    for ex in (
                        "ARA TOPLAM", "ARATOPLAM", "SUBTOTAL", "SUB TOTAL",
                        "TOPKDV", "TOP KDV", "TOPLAM KDV", "KDV TOPLAM",
                        "MAL/HIZMET", "MAL HIZMET", "HIZMET TOPLAM", "KDV HARIC",
                    )
                )
            ):
                grand_total = val
                field_bboxes["grand_total"] = _merge_bboxes([t["bbox"] for t in row])
                field_confidences["grand_total"] = val_tok["confidence"]

        # Fall back directly to ONNX LayoutLMv3 predictions if explicit Turkish keywords were absent
        if grand_total is None and ml_totals:
            best = max(ml_totals, key=lambda t: t["ml_confidence"])
            grand_total = _parse_money(best["text"])
            field_bboxes["grand_total"] = best["bbox"]
            field_confidences["grand_total"] = best["confidence"]

        if vat_total is None and ml_taxes:
            best = max(ml_taxes, key=lambda t: t["ml_confidence"])
            vat_total = _parse_money(best["text"])
            field_bboxes["vat_total"] = best["bbox"]
            field_confidences["vat_total"] = best["confidence"]

        if subtotal is None and ml_subtotals:
            best = max(ml_subtotals, key=lambda t: t["ml_confidence"])
            subtotal = _parse_money(best["text"])
            field_bboxes["subtotal"] = best["bbox"]
            field_confidences["subtotal"] = best["confidence"]

        # 4. Line Items — Fuse LayoutLMv3 MENU.* classifications with horizontal row geometry
        line_items: List[Dict[str, Any]] = []
        total_y = field_bboxes["grand_total"][1] if "grand_total" in field_bboxes else 950
        vat_y = field_bboxes["vat_total"][1] if "vat_total" in field_bboxes else total_y
        summary_cutoff_y = min(total_y, vat_y)

        for row in ordered_rows:
            row_bbox = _merge_bboxes([t["bbox"] for t in row])
            if row_bbox[1] >= summary_cutoff_y - 4:
                continue
            row_text = " ".join(t["text"] for t in row).strip()
            row_upper = _tr_upper(row_text)
            if merchant_name and row_text == merchant_name:
                continue
            if any(kw in row_upper for kw in NON_ITEM_KEYWORDS) or POS_WORD_RE.search(row_upper):
                continue

            # Find rightmost price token on the row (tagged MENU.PRICE by LayoutLMv3 or matching price format)
            price_tok = None
            for tok in reversed(row):
                if "MENU.PRICE" in tok["ml_label"] or "MENU.ITEMSUBTOTAL" in tok["ml_label"]:
                    if _parse_money(tok["text"]) is not None:
                        price_tok = tok
                        break
            if price_tok is None:
                for tok in reversed(row):
                    if tok["bbox"][0] >= 520 and PRICE_RE.match(tok["text"]):
                        price_tok = tok
                        break
            if price_tok is None:
                continue

            line_total = _parse_money(price_tok["text"])
            if line_total is None or line_total <= 0:
                continue

            # Extract KDV rate if printed on the item row (e.g., %1, %10, %20, KDV %10, or 10%)
            vat_rate: Optional[float] = None
            m_vat = VAT_RATE_RE.search(row_text) or VAT_RATE_SUFFIX_RE.search(row_text)
            if m_vat:
                rate_str = next((g for g in m_vat.groups() if g), None)
                if rate_str:
                    vat_rate = float(rate_str)

            # Build clean item description excluding the rightmost price & VAT rate tag
            desc_tokens = [
                t for t in row
                if t is not price_tok and not VAT_RATE_RE.fullmatch(t["text"])
            ]
            desc = " ".join(t["text"] for t in desc_tokens).strip()
            if len(desc) < 2:
                continue

            item_conf = round(float(np.mean([t["confidence"] for t in row])), 4)
            line_items.append(
                {
                    "description": desc,
                    "quantity": 1.0,
                    "unit_price": line_total,
                    "line_total": line_total,
                    "vat_rate": vat_rate,
                    "bbox": row_bbox,
                    "confidence": item_conf,
                }
            )

        # Keep subtotal truthful:
        # 1) If absent, derive net subtotal = grand_total - vat_total.
        # 2) On Turkish retail receipts, ARA TOPLAM is often KDV-inclusive (= grand_total);
        #    if subtotal == grand_total while vat_total > 0, reconcile to net subtotal.
        subtotal_derived = False
        if (
            subtotal is None
            and grand_total is not None
            and vat_total is not None
            and grand_total >= vat_total
        ):
            subtotal = round(grand_total - vat_total, 2)
            subtotal_derived = True
        elif (
            subtotal is not None
            and grand_total is not None
            and vat_total is not None
            and vat_total > 0
            and abs(subtotal - grand_total) <= 0.02
            and grand_total > vat_total
        ):
            subtotal = round(grand_total - vat_total, 2)
            subtotal_derived = True

        all_confs = list(field_confidences.values()) + [it["confidence"] for it in line_items]
        min_confidence = round(min(all_confs), 4) if all_confs else 0.0

        full_text = " ".join(t["text"] for t in annotated)

        # Backfill missing line-item KDV rates from the receipt's KDV summary table (e.g. "KDV Orani %10")
        # or from the exact Turkish KDV tier implied by vat_total / subtotal (1%, 8%, 10%, 18%, 20%).
        if line_items and any(it.get("vat_rate") is None for it in line_items):
            summary_rates = set()
            for m_sr in VAT_RATE_RE.finditer(full_text):
                r_str = next((g for g in m_sr.groups() if g), None)
                if r_str:
                    summary_rates.add(float(r_str))

            inferred_rate: Optional[float] = None
            if len(summary_rates) == 1:
                inferred_rate = next(iter(summary_rates))
            elif subtotal and subtotal > 0 and vat_total is not None and vat_total >= 0:
                implied = (vat_total / subtotal) * 100.0
                for tier in (0.0, 1.0, 8.0, 10.0, 18.0, 20.0):
                    if abs(implied - tier) <= 0.45:
                        inferred_rate = tier
                        break

            if inferred_rate is not None:
                for it in line_items:
                    if it.get("vat_rate") is None:
                        it["vat_rate"] = inferred_rate

        category = _infer_category(merchant_name or "", full_text)

        out: Dict[str, Any] = {
            "merchant_name": merchant_name,
            "category": category,
            "receipt_date": receipt_date,
            "subtotal": subtotal,
            "subtotal_derived": subtotal_derived,
            "vat_total": vat_total,
            "grand_total": grand_total,
            "min_confidence": min_confidence,
            "field_bboxes": field_bboxes,
            "field_confidences": field_confidences,
            "line_items": line_items,
            "token_count": len(annotated),
            "model_info": {
                "model_id": self.meta.get("model_id"),
                "quantization": self.meta.get("quantization", "INT8"),
                "size_mb": self.meta.get("size_mb"),
            },
        }
        if include_tokens:
            out["tokens"] = annotated
        return out
