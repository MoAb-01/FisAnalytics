FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_HTTP_TIMEOUT=180 \
    UV_CACHE_DIR=/root/.cache/uv \
    OPENCV_IO_MAX_IMAGE_PIXELS=25000000 \
    MODEL_DIR=/models \
    HF_HOME=/models/hf_cache \
    PADDLE_HOME=/models/paddle_cache

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    libsm6 \
    libxext6 \
    libxrender1 \
    curl \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir uv

WORKDIR /srv/ai-engine

# Split into 3 compact cached layers with --no-compile for fast Docker Desktop exports
# Single OpenCV package (`opencv-contrib-python`) avoids multi-wheel cv2 namespace collisions
RUN --mount=type=cache,target=/root/.cache/uv \
    uv pip install --system --no-compile \
    fastapi==0.115.6 \
    "uvicorn[standard]==0.34.0" \
    python-multipart==0.0.20 \
    pydantic==2.10.4 \
    numpy==1.26.4 \
    Pillow==10.4.0 \
    pypdfium2==4.30.0

RUN --mount=type=cache,target=/root/.cache/uv \
    uv pip install --system --no-compile \
    paddlepaddle==2.6.2 \
    paddleocr==2.9.1 \
    opencv-python==4.10.0.84 \
    opencv-contrib-python==4.10.0.84

RUN --mount=type=cache,target=/root/.cache/uv \
    uv pip install --system --no-compile \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    torch==2.5.1+cpu \
    transformers==4.46.3 \
    onnx==1.17.0 \
    onnxruntime==1.20.1

RUN --mount=type=cache,target=/root/.cache/uv \
    uv pip install --system --no-compile \
    rapidocr==3.4.2

COPY scripts ./scripts
COPY app ./app

RUN groupadd --system --gid 10001 appuser \
    && useradd --system --uid 10001 --gid 10001 --home-dir /models --shell /usr/sbin/nologin appuser \
    && mkdir -p /models /models/rapidocr \
    && rm -rf /usr/local/lib/python3.11/site-packages/rapidocr/models \
    && ln -s /models/rapidocr /usr/local/lib/python3.11/site-packages/rapidocr/models \
    && chown -R 10001:10001 /models /srv/ai-engine

ENV HOME=/models
USER 10001

EXPOSE 8001

# Prepare/verify ONNX INT8 model in persistent `ai_models` volume on first start, then boot FastAPI
CMD ["sh", "-c", "python scripts/prepare_model.py && uvicorn app.main:app --host 0.0.0.0 --port 8001"]
