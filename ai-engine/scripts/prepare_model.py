"""
FişAnalytics — Layer 3 Model Preparation Script (FR-3.3)
Downloads the configured Hugging Face LayoutLMv3 receipt checkpoint, exports it
to ONNX, and applies dynamic INT8 quantization via ONNX Runtime.

Artifacts are cached inside MODEL_DIR (/models, backed by Docker volume `ai_models`)
so container restarts load the quantized ONNX INT8 graph immediately without re-downloading.
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path

logging.basicConfig(level=logging.INFO, format="[prepare_model] %(levelname)s %(message)s")
logger = logging.getLogger("prepare_model")

MODEL_ID = os.getenv("LAYOUTLM_MODEL_ID", "nielsr/layoutlmv3-finetuned-cord")
MODEL_DIR = Path(os.getenv("MODEL_DIR", "/models"))
ONNX_INT8_PATH = MODEL_DIR / "layoutlmv3_int8.onnx"
ONNX_FP32_PATH = MODEL_DIR / "layoutlmv3_fp32.onnx"
ONNX_PREP_PATH = MODEL_DIR / "layoutlmv3_prep.onnx"
PROCESSOR_DIR = MODEL_DIR / "processor"
META_PATH = MODEL_DIR / "model_meta.json"


def is_ready() -> bool:
    if not (ONNX_INT8_PATH.exists() and PROCESSOR_DIR.exists() and META_PATH.exists()):
        return False
    try:
        meta = json.loads(META_PATH.read_text(encoding="utf-8"))
        return meta.get("model_id") == MODEL_ID and meta.get("quantization") == "INT8"
    except Exception:
        return False


def export_and_quantize() -> None:
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    if is_ready():
        logger.info("Cached ONNX INT8 model already ready at %s (%s)", ONNX_INT8_PATH, MODEL_ID)
        return

    # Lazy-import heavy ML stack ONLY when first-time export/quantization is actually needed
    import numpy as np
    import onnxruntime as ort
    import torch
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from onnxruntime.quantization.shape_inference import quant_pre_process
    from PIL import Image
    from transformers import AutoProcessor, LayoutLMv3ForTokenClassification

    class LayoutLMv3OnnxWrapper(torch.nn.Module):
        """Explicit kwarg wrapper so ONNX inputs match (input_ids, attention_mask, bbox, pixel_values)."""

        def __init__(self, model: LayoutLMv3ForTokenClassification) -> None:
            super().__init__()
            self.model = model

        def forward(
            self,
            input_ids: torch.Tensor,
            attention_mask: torch.Tensor,
            bbox: torch.Tensor,
            pixel_values: torch.Tensor,
        ) -> torch.Tensor:
            return self.model(
                input_ids=input_ids,
                attention_mask=attention_mask,
                bbox=bbox,
                pixel_values=pixel_values,
                return_dict=True,
            ).logits

    logger.info("Downloading Hugging Face checkpoint: %s", MODEL_ID)
    processor = AutoProcessor.from_pretrained(MODEL_ID, apply_ocr=False)
    model = LayoutLMv3ForTokenClassification.from_pretrained(
        MODEL_ID,
        attn_implementation="eager",
    )
    model.eval()
    wrapped_model = LayoutLMv3OnnxWrapper(model)
    wrapped_model.eval()

    # Persist processor locally for offline runtime loading
    PROCESSOR_DIR.mkdir(parents=True, exist_ok=True)
    processor.save_pretrained(str(PROCESSOR_DIR))

    # Build representative dummy multimodal inputs (text tokens + [0, 1000] boxes + 224x224 image)
    dummy_img = Image.new("RGB", (224, 224), color=(255, 255, 255))
    encoding = processor(
        dummy_img,
        ["ANADOLU", "MARKET", "TOPLAM", "470,50"],
        boxes=[[100, 50, 400, 100], [420, 50, 750, 100], [100, 700, 350, 750], [680, 700, 900, 750]],
        return_tensors="pt",
        padding="max_length",
        truncation=True,
        max_length=64,
    )

    input_ids = encoding["input_ids"]
    attention_mask = encoding["attention_mask"]
    bbox = encoding["bbox"]
    pixel_values = encoding["pixel_values"]

    logger.info("Exporting LayoutLMv3 to ONNX FP32: %s", ONNX_FP32_PATH)
    with torch.no_grad():
        torch.onnx.export(
            wrapped_model,
            (input_ids, attention_mask, bbox, pixel_values),
            str(ONNX_FP32_PATH),
            input_names=["input_ids", "attention_mask", "bbox", "pixel_values"],
            output_names=["logits"],
            dynamic_axes={
                "input_ids": {0: "batch_size", 1: "seq_len"},
                "attention_mask": {0: "batch_size", 1: "seq_len"},
                "bbox": {0: "batch_size", 1: "seq_len"},
                "pixel_values": {0: "batch_size"},
                "logits": {0: "batch_size", 1: "seq_len"},
            },
            opset_version=14,
            do_constant_folding=True,
        )

    logger.info("Pre-processing ONNX graph for dynamic INT8 quantization...")
    quant_input_path = ONNX_FP32_PATH
    try:
        quant_pre_process(
            input_model=str(ONNX_FP32_PATH),
            output_model_path=str(ONNX_PREP_PATH),
            skip_symbolic_shape=False,
        )
        quant_input_path = ONNX_PREP_PATH
    except Exception as exc:
        logger.warning("quant_pre_process fallback to raw FP32 graph: %s", exc)

    logger.info("Quantizing ONNX model dynamically to INT8 (MatMul/Gemm): %s", ONNX_INT8_PATH)
    # Quantizing MatMul/Gemm avoids unsupported quantized ConvInteger ops on some CPU builds
    quantize_dynamic(
        model_input=str(quant_input_path),
        model_output=str(ONNX_INT8_PATH),
        op_types_to_quantize=["MatMul", "Gemm"],
        weight_type=QuantType.QUInt8,
    )

    # Remove intermediate FP32/prep artifacts to save volume space
    for tmp_path in (ONNX_FP32_PATH, ONNX_PREP_PATH):
        if tmp_path.exists():
            tmp_path.unlink()

    # Smoke-test quantized ONNX INT8 inference at multiple dynamic sequence lengths (16, 64, 96)
    logger.info("Running ONNX Runtime INT8 dynamic-seq_len smoke tests...")
    sess = ort.InferenceSession(str(ONNX_INT8_PATH), providers=["CPUExecutionProvider"])
    smoke_shapes = []
    for test_len in (16, 64, 96):
        enc_test = processor(
            dummy_img,
            ["ANADOLU", "MARKET", "TOPLAM", "470,50"],
            boxes=[[100, 50, 400, 100], [420, 50, 750, 100], [100, 700, 350, 750], [680, 700, 900, 750]],
            return_tensors="np",
            padding="max_length",
            truncation=True,
            max_length=test_len,
        )
        out = sess.run(
            ["logits"],
            {
                "input_ids": enc_test["input_ids"].astype(np.int64),
                "attention_mask": enc_test["attention_mask"].astype(np.int64),
                "bbox": enc_test["bbox"].astype(np.int64),
                "pixel_values": enc_test["pixel_values"].astype(np.float32),
            },
        )
        smoke_shapes.append(list(out[0].shape))
    logits_shape = smoke_shapes[1]
    size_mb = round(ONNX_INT8_PATH.stat().st_size / (1024 * 1024), 2)

    meta = {
        "model_id": MODEL_ID,
        "quantization": "INT8",
        "onnx_file": ONNX_INT8_PATH.name,
        "size_mb": size_mb,
        "num_labels": len(model.config.id2label),
        "id2label": {str(k): v for k, v in model.config.id2label.items()},
        "smoke_test_logits_shape": logits_shape,
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    logger.info(
        "ONNX INT8 model ready! Size=%.2f MB, labels=%d, smoke_shape=%s",
        size_mb,
        meta["num_labels"],
        logits_shape,
    )


if __name__ == "__main__":
    export_and_quantize()
