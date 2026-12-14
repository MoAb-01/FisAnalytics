"""
FişAnalytics — Layer 3 Preprocessing (FR-3.1)
Handles PDF rendering, OpenCV receipt contour detection, 4-point homography
perspective deskewing, subtle rotation alignment, and CLAHE contrast normalization.
"""

from __future__ import annotations

import io
from dataclasses import dataclass

import cv2
import numpy as np
import pypdfium2 as pdfium
from PIL import Image, ImageOps

MAX_DECODE_PIXELS = 25_000_000  # 25 MP cap (~75 MB BGR) defending against decompression bombs
MAX_PDF_PAGE_PT = 20_000.0
MAX_RENDER_DIM = 2400
Image.MAX_IMAGE_PIXELS = MAX_DECODE_PIXELS


@dataclass
class PreprocessResult:
    image_bgr: np.ndarray
    width: int
    height: int
    perspective_warped: bool
    deskew_angle_deg: float


def _order_quad_points(pts: np.ndarray) -> np.ndarray:
    """Orders 4 contour vertices as [top-left, top-right, bottom-right, bottom-left]."""
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]
    rect[2] = pts[np.argmax(s)]
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]
    rect[3] = pts[np.argmax(diff)]
    return rect


def _four_point_warp(image: np.ndarray, pts: np.ndarray) -> np.ndarray:
    rect = _order_quad_points(pts)
    tl, tr, br, bl = rect

    width_a = np.linalg.norm(br - bl)
    width_b = np.linalg.norm(tr - tl)
    max_width = max(int(round(max(width_a, width_b))), 200)

    height_a = np.linalg.norm(tr - br)
    height_b = np.linalg.norm(tl - bl)
    max_height = max(int(round(max(height_a, height_b))), 200)

    dst = np.array(
        [
            [0, 0],
            [max_width - 1, 0],
            [max_width - 1, max_height - 1],
            [0, max_height - 1],
        ],
        dtype="float32",
    )
    matrix = cv2.getPerspectiveTransform(rect, dst)
    return cv2.warpPerspective(
        image,
        matrix,
        (max_width, max_height),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )


def _detect_receipt_quad(bgr: np.ndarray) -> np.ndarray | None:
    """Detects a clear 4-sided document contour when the receipt sits on a contrasting background."""
    h, w = bgr.shape[:2]
    img_area = float(h * w)
    scale = 1.0
    if max(h, w) > 1000:
        scale = 1000.0 / max(h, w)
        small = cv2.resize(bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    else:
        small = bgr

    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edged = cv2.Canny(blurred, 50, 150)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
    closed = cv2.morphologyEx(edged, cv2.MORPH_CLOSE, kernel, iterations=2)

    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None

    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:5]
    small_area = float(small.shape[0] * small.shape[1])

    for cnt in contours:
        area = cv2.contourArea(cnt)
        # Document must occupy 25%–94% of the capture frame to avoid warping an already-cropped image
        if area < small_area * 0.25 or area > small_area * 0.94:
            continue
        peri = cv2.arcLength(cnt, True)
        approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
        if len(approx) == 4 and cv2.isContourConvex(approx):
            pts = approx.reshape(4, 2).astype("float32") / scale
            # Verify resulting quad has sensible bounds
            if cv2.contourArea(pts) >= img_area * 0.24:
                return pts
    return None


def _estimate_fine_skew(bgr: np.ndarray) -> float:
    """Estimates small rotational skew (±1°..15°) using Hough line orientation on text strokes."""
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (3, 3), 0)
    edges = cv2.Canny(blur, 50, 150, apertureSize=3)
    lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=np.pi / 180.0,
        threshold=80,
        minLineLength=max(40, int(bgr.shape[1] * 0.15)),
        maxLineGap=12,
    )
    if lines is None:
        return 0.0

    angles = []
    for line in lines[:, 0, :]:
        x1, y1, x2, y2 = line
        dx, dy = float(x2 - x1), float(y2 - y1)
        if abs(dx) < 1e-3:
            continue
        deg = float(np.degrees(np.arctan2(dy, dx)))
        if -15.0 <= deg <= 15.0:
            angles.append(deg)

    if len(angles) < 3:
        return 0.0
    median_angle = float(np.median(angles))
    return median_angle if abs(median_angle) >= 0.8 else 0.0


def _rotate_bound(bgr: np.ndarray, angle_deg: float) -> np.ndarray:
    h, w = bgr.shape[:2]
    cx, cy = w / 2.0, h / 2.0
    m = cv2.getRotationMatrix2D((cx, cy), angle_deg, 1.0)
    cos = abs(m[0, 0])
    sin = abs(m[0, 1])
    nw = int(round((h * sin) + (w * cos)))
    nh = int(round((h * cos) + (w * sin)))
    m[0, 2] += (nw / 2.0) - cx
    m[1, 2] += (nh / 2.0) - cy
    return cv2.warpAffine(
        bgr,
        m,
        (nw, nh),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )


def _normalize_contrast(bgr: np.ndarray) -> np.ndarray:
    """Applies gentle LAB-space CLAHE to sharpen faded thermal receipt prints without losing color."""
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_eq = clahe.apply(l_chan)
    merged = cv2.merge((l_eq, a_chan, b_chan))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def decode_input_to_bgr(file_bytes: bytes, content_type: str = "", filename: str = "") -> np.ndarray:
    """
    Safely decodes .jpg, .png, or first page of a .pdf into an OpenCV BGR image.
    Uses strict magic-byte detection (never trusts filename) and guards against
    image/PDF decompression bomb OOM attacks (C-1).
    """
    if file_bytes.startswith(b"%PDF-"):
        try:
            pdf = pdfium.PdfDocument(file_bytes)
        except Exception as exc:
            raise ValueError("Unable to parse uploaded PDF document.") from exc
        try:
            if len(pdf) == 0:
                raise ValueError("Uploaded PDF contains no pages.")
            page = pdf[0]
            try:
                pw, ph = page.get_size()
                if pw <= 0 or ph <= 0 or pw > MAX_PDF_PAGE_PT or ph > MAX_PDF_PAGE_PT:
                    raise ValueError("PDF page dimensions exceed safe processing bounds.")
                scale = min(2.5, MAX_RENDER_DIM / float(max(pw, ph)))
                scale = max(scale, 0.25)
                bitmap = page.render(scale=scale)
                try:
                    pil_img = bitmap.to_pil().convert("RGB")
                finally:
                    bitmap.close()
            finally:
                page.close()
        finally:
            pdf.close()
        return cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)

    # Pre-check raster header & downscale inside Pillow BEFORE NumPy/OpenCV allocation (P0-4)
    try:
        with Image.open(io.BytesIO(file_bytes)) as im:
            w, h = im.size
            if w <= 0 or h <= 0 or (w * h) > MAX_DECODE_PIXELS:
                raise ValueError("Image pixel dimensions exceed safe limit (25 MP).")
            try:
                im.draft("RGB", (1600, 1600))
            except Exception:
                pass
            im.load()
            im = ImageOps.exif_transpose(im)
            if max(im.size) > 1600:
                im.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            rgb = im.convert("RGB")
            bgr = cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2BGR)
    except Image.DecompressionBombError as exc:
        raise ValueError("Image rejected as potential decompression bomb.") from exc
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("Unable to decode image bytes (expected valid JPEG, PNG, or PDF).") from exc

    return bgr


def preprocess_document(
    file_bytes: bytes,
    content_type: str = "",
    filename: str = "",
) -> PreprocessResult:
    """Full FR-3.1 pipeline: decode -> perspective deskew -> fine rotation -> CLAHE contrast."""
    bgr = decode_input_to_bgr(file_bytes, content_type=content_type, filename=filename)

    # Cap ultra-high-resolution captures cleanly so OCR & inference stay fast and bounded
    h, w = bgr.shape[:2]
    max_dim = 1600
    if max(h, w) > max_dim:
        ratio = max_dim / float(max(h, w))
        bgr = cv2.resize(bgr, (int(round(w * ratio)), int(round(h * ratio))), interpolation=cv2.INTER_AREA)

    warped = False
    quad = _detect_receipt_quad(bgr)
    if quad is not None:
        bgr = _four_point_warp(bgr, quad)
        warped = True

    skew_deg = _estimate_fine_skew(bgr)
    if abs(skew_deg) >= 0.8:
        bgr = _rotate_bound(bgr, skew_deg)

    bgr = _normalize_contrast(bgr)
    fh, fw = bgr.shape[:2]
    return PreprocessResult(
        image_bgr=bgr,
        width=fw,
        height=fh,
        perspective_warped=warped,
        deskew_angle_deg=round(skew_deg, 2),
    )
