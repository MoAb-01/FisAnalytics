"""
FişAnalytics — Layer 3 Spatial OCR (FR-3.2)
Runs PaddleOCR PP-OCR Latin models via ONNX Runtime (RapidOCR) on deskewed receipt
images and maps every detected token onto the unified scale-invariant [0, 1000]
2D spatial bounding-box coordinate grid.
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from pathlib import Path
from typing import List

import cv2
import numpy as np
from rapidocr import EngineType, LangRec, OCRVersion, RapidOCR

logger = logging.getLogger("ai_engine.ocr")


@dataclass
class OcrToken:
    text: str
    bbox: List[int]  # [x_min, y_min, x_max, y_max] normalized to [0, 1000]
    confidence: float
    line_index: int


class SpatialOcrEngine:
    def __init__(self) -> None:
        cv2.setNumThreads(1)
        Path(os.getenv("MODEL_DIR", "/models")).joinpath("rapidocr").mkdir(parents=True, exist_ok=True)

        cpu_threads = max(1, int(os.getenv("PADDLE_CPU_THREADS", "2")))
        self._use_angle_cls = os.getenv("PADDLEOCR_USE_ANGLE_CLS", "false").strip().lower() in (
            "1",
            "true",
            "yes",
        )
        logger.info(
            "Initializing RapidOCR (PP-OCR Latin on ONNX Runtime, threads=%d, angle_cls=%s)...",
            cpu_threads,
            self._use_angle_cls,
        )
        self._ocr = RapidOCR(
            params={
                "Global.use_det": True,
                "Global.use_cls": self._use_angle_cls,
                "Global.use_rec": True,
                "Det.engine_type": EngineType.ONNXRUNTIME,
                "Rec.engine_type": EngineType.ONNXRUNTIME,
                "Rec.lang_type": LangRec.LATIN,
                "Rec.ocr_version": OCRVersion.PPOCRV5,
                "EngineConfig.onnxruntime.intra_op_num_threads": cpu_threads,
                "EngineConfig.onnxruntime.inter_op_num_threads": 1,
            }
        )
        logger.info("RapidOCR (ONNX Runtime) initialized cleanly.")

    @staticmethod
    def _clamp_1000(val: float) -> int:
        return max(0, min(1000, int(round(val))))

    def extract(self, image_bgr: np.ndarray) -> List[OcrToken]:
        h, w = image_bgr.shape[:2]
        if h <= 0 or w <= 0:
            return []

        res = self._ocr(image_bgr, use_det=True, use_cls=self._use_angle_cls, use_rec=True)
        boxes = getattr(res, "boxes", None)
        txts = getattr(res, "txts", None)
        scores = getattr(res, "scores", None)
        if boxes is None or txts is None or len(txts) == 0:
            return []

        if scores is None:
            scores = [0.9] * len(txts)

        # Collect line-level detections with normalized [0, 1000] boxes
        lines = []
        for poly, text, conf in zip(boxes, txts, scores):
            cleaned = (str(text) if text is not None else "").strip()
            if not cleaned:
                continue
            xs = [float(pt[0]) for pt in poly]
            ys = [float(pt[1]) for pt in poly]
            x1 = self._clamp_1000(min(xs) * 1000.0 / w)
            y1 = self._clamp_1000(min(ys) * 1000.0 / h)
            x2 = self._clamp_1000(max(xs) * 1000.0 / w)
            y2 = self._clamp_1000(max(ys) * 1000.0 / h)
            if x2 <= x1:
                x2 = min(1000, x1 + 1)
            if y2 <= y1:
                y2 = min(1000, y1 + 1)
            lines.append(
                {
                    "text": cleaned,
                    "bbox": [x1, y1, x2, y2],
                    "conf": float(conf),
                    "y_mid": (y1 + y2) / 2.0,
                    "height": max(1, y2 - y1),
                }
            )

        if not lines:
            return []

        # Sort lines into natural visual rows (top-to-bottom, left-to-right within each row)
        lines.sort(key=lambda item: (item["y_mid"], item["bbox"][0]))
        grouped_rows: List[List[dict]] = []
        for ln in lines:
            placed = False
            for row in grouped_rows:
                ref = row[0]
                tol = max(10.0, min(ref["height"], ln["height"]) * 0.65)
                if abs(ln["y_mid"] - ref["y_mid"]) <= tol:
                    row.append(ln)
                    placed = True
                    break
            if not placed:
                grouped_rows.append([ln])

        for row in grouped_rows:
            row.sort(key=lambda item: item["bbox"][0])
        grouped_rows.sort(key=lambda row: min(item["y_mid"] for item in row))

        # Split multi-word OCR detections into word-level tokens with proportional [0, 1000] boxes
        tokens: List[OcrToken] = []
        for row_idx, row in enumerate(grouped_rows):
            for ln in row:
                words = ln["text"].split()
                x1, y1, x2, y2 = ln["bbox"]
                if len(words) <= 1:
                    tokens.append(
                        OcrToken(
                            text=ln["text"],
                            bbox=[x1, y1, x2, y2],
                            confidence=round(ln["conf"], 4),
                            line_index=row_idx,
                        )
                    )
                    continue

                total_chars = sum(len(wd) for wd in words) + max(0, len(words) - 1)
                span_w = max(1, x2 - x1)
                cursor = 0
                for wd in words:
                    wx1 = self._clamp_1000(x1 + span_w * (cursor / total_chars))
                    cursor += len(wd)
                    wx2 = self._clamp_1000(x1 + span_w * (cursor / total_chars))
                    if wx2 <= wx1:
                        wx2 = min(1000, wx1 + 1)
                    cursor += 1
                    tokens.append(
                        OcrToken(
                            text=wd,
                            bbox=[wx1, y1, wx2, y2],
                            confidence=round(ln["conf"], 4),
                            line_index=row_idx,
                        )
                    )

        return tokens
