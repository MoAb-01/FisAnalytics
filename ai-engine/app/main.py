"""
FişAnalytics — Layer 3 AI Engine Internal FastAPI Service (FR-3.1, FR-3.2, FR-3.3)
Runs exclusively on the internal Docker bridge network (`fis_internal`).
Includes bounded admission control (HTTP 503 backpressure), disconnect checks,
and compact 1280px preview encoding to stay memory-safe under heavy load.
"""

from __future__ import annotations

import asyncio
import base64
import hmac
import logging
import os
import time
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

import cv2
from fastapi import FastAPI, File, Header, HTTPException, Query, Request, UploadFile

from app.classifier import LayoutLMv3OnnxClassifier
from app.ocr import SpatialOcrEngine
from app.preprocess import preprocess_document

logging.basicConfig(level=logging.INFO, format="[ai-engine] %(levelname)s %(message)s")
logger = logging.getLogger("ai_engine")

state: Dict[str, Any] = {
    "ocr": None,
    "classifier": None,
}
_INTERNAL_SECRET = os.getenv("AI_INTERNAL_SECRET", "").strip()
_MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_SIZE_MB", "15")) * 1024 * 1024
_MAX_IN_FLIGHT = int(os.getenv("AI_MAX_IN_FLIGHT", "5"))
_in_flight = 0
_in_flight_lock = asyncio.Lock()
_infer_sem = asyncio.Semaphore(1)


def _run_pipeline_sync(
    raw_bytes: bytes, content_type: str, filename: str, include_tokens: bool
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    prep = preprocess_document(
        raw_bytes,
        content_type=content_type,
        filename=filename,
    )
    t_prep = time.perf_counter()
    tokens = state["ocr"].extract(prep.image_bgr)
    t_ocr = time.perf_counter()

    # Zero-copy reversed channel view avoids duplicating full-res BGR -> RGB array
    image_rgb_view = prep.image_bgr[:, :, ::-1]
    result = state["classifier"].classify(image_rgb_view, tokens, include_tokens=include_tokens)
    t_cls = time.perf_counter()

    # Resize inspection preview to max 1280px (Q=78): cuts payload ~70% with exact [0, 1000] overlay alignment
    prev = prep.image_bgr
    ph, pw = prev.shape[:2]
    if max(ph, pw) > 1280:
        scale = 1280.0 / float(max(ph, pw))
        prev = cv2.resize(prev, (int(pw * scale), int(ph * scale)), interpolation=cv2.INTER_AREA)
    ok_enc, jpeg_buf = cv2.imencode(
        ".jpg",
        prev,
        [int(cv2.IMWRITE_JPEG_QUALITY), 78, int(cv2.IMWRITE_JPEG_OPTIMIZE), 1],
    )
    result["preview_jpeg_b64"] = base64.b64encode(jpeg_buf.tobytes()).decode("ascii") if ok_enc else None
    result["preprocessing"] = {
        "width": prev.shape[1],
        "height": prev.shape[0],
        "perspective_warped": prep.perspective_warped,
        "deskew_angle_deg": prep.deskew_angle_deg,
    }
    result["timings_ms"] = {
        "preprocess": round((t_prep - t0) * 1000, 1),
        "ocr": round((t_ocr - t_prep) * 1000, 1),
        "classify_onnx_int8": round((t_cls - t_ocr) * 1000, 1),
        "total": round((t_cls - t0) * 1000, 1),
    }
    return result


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Booting Layer 3 AI Engine...")
    state["ocr"] = SpatialOcrEngine()
    state["classifier"] = LayoutLMv3OnnxClassifier()
    logger.info("Layer 3 AI Engine ready for internal inference (max_in_flight=%d).", _MAX_IN_FLIGHT)
    yield
    state["ocr"] = None
    state["classifier"] = None


app = FastAPI(
    title="FişAnalytics AI Engine (Internal)",
    version="1.0.0",
    lifespan=lifespan,
)


@app.get("/health")
async def health() -> Dict[str, Any]:
    ready = state["ocr"] is not None and state["classifier"] is not None
    if not ready:
        raise HTTPException(status_code=503, detail="AI Engine still initializing")
    return {
        "status": "ok",
        "model_ready": True,
        "model": state["classifier"].meta.get("model_id"),
        "quantization": state["classifier"].meta.get("quantization"),
        "size_mb": state["classifier"].meta.get("size_mb"),
        "queue_depth": _in_flight,
    }


@app.post("/internal/extract")
async def extract_receipt(
    request: Request,
    file: UploadFile = File(...),
    include_tokens: bool = Query(default=False),
    x_internal_secret: Optional[str] = Header(default=None, alias="X-Internal-Secret"),
) -> Dict[str, Any]:
    global _in_flight

    if _INTERNAL_SECRET:
        if not x_internal_secret or not hmac.compare_digest(x_internal_secret, _INTERNAL_SECRET):
            raise HTTPException(status_code=403, detail="Unauthorized internal caller.")

    if state["ocr"] is None or state["classifier"] is None:
        raise HTTPException(status_code=503, detail="AI Engine is not ready")

    async with _in_flight_lock:
        if _in_flight >= _MAX_IN_FLIGHT:
            raise HTTPException(
                status_code=503,
                detail="AI Engine is busy processing other receipts. Please retry shortly.",
                headers={"Retry-After": "10"},
            )
        _in_flight += 1

    try:
        raw_bytes = await file.read(_MAX_UPLOAD_BYTES + 1)
        await file.close()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="Empty file payload.")
        if len(raw_bytes) > _MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Payload exceeds maximum allowed upload size.")

        async with _infer_sem:
            if await request.is_disconnected():
                raise HTTPException(status_code=499, detail="Caller disconnected before inference.")
            return await asyncio.to_thread(
                _run_pipeline_sync,
                raw_bytes,
                file.content_type or "",
                file.filename or "",
                include_tokens,
            )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        async with _in_flight_lock:
            _in_flight -= 1
