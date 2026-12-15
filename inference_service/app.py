"""
OSTEOSCAN AI — Persistent Python FastAPI Inference Service
Loads osteoscan_model.keras automatically on container startup and computes
3-class spinal X-ray predictions + authentic tf.GradientTape Grad-CAM heatmaps.
Supports both nested MobileNetV2 Functional backbones and flat Functional graphs.
"""

import base64
import io
import os
from contextlib import asynccontextmanager
from typing import Dict, Optional, Tuple

import cv2
import numpy as np
import tensorflow as tf
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

CLASS_NAMES = ["Normal", "Osteopenia", "Osteoporosis"]
IMAGE_SIZE = (224, 224)
MODEL_PATH = os.getenv("OSTEOSCAN_MODEL_PATH", "osteoscan_model.keras")
SHARED_SECRET = os.getenv("FASTAPI_SHARED_SECRET", "")

model: Optional[tf.keras.Model] = None
backbone_layer_name: Optional[str] = None
gradcam_target_layer: Optional[str] = None
model_has_internal_rescaling: bool = False


def inspect_model_architecture(keras_model: tf.keras.Model) -> Tuple[Optional[str], str, bool]:
    has_rescaling = any(
        isinstance(layer, tf.keras.layers.Rescaling)
        or layer.name.startswith("true_divide")
        or layer.name.startswith("rescaling")
        for layer in keras_model.layers
    )

    for layer in keras_model.layers:
        if isinstance(layer, tf.keras.Model) and "mobilenet" in layer.name.lower():
            for inner in reversed(layer.layers):
                if isinstance(inner, (tf.keras.layers.Conv2D, tf.keras.layers.DepthwiseConv2D)) or "out_relu" in inner.name.lower():
                    return layer.name, inner.name, has_rescaling

    for layer in reversed(keras_model.layers):
        if isinstance(layer, (tf.keras.layers.Conv2D, tf.keras.layers.DepthwiseConv2D)) or "out_relu" in layer.name.lower():
            return None, layer.name, has_rescaling

    return None, "out_relu", has_rescaling


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global model, backbone_layer_name, gradcam_target_layer, model_has_internal_rescaling
    if os.path.exists(MODEL_PATH):
        model = tf.keras.models.load_model(MODEL_PATH, compile=False)
        backbone_layer_name, gradcam_target_layer, model_has_internal_rescaling = (
            inspect_model_architecture(model)
        )
        # Warmup pass
        dummy = np.zeros((1, IMAGE_SIZE[0], IMAGE_SIZE[1], 3), dtype=np.float32)
        model.predict(dummy, verbose=0)
        print(
            f"Loaded {MODEL_PATH} (backbone={backbone_layer_name}, gradcam_layer={gradcam_target_layer}, internal_rescaling={model_has_internal_rescaling})"
        )
    else:
        model = None
        print(f"WARNING: Trained model not found at {MODEL_PATH}.")
    yield


app = FastAPI(
    title="OSTEOSCAN AI Inference Service",
    description="MobileNetV2 3-class spinal X-ray classification & Grad-CAM explainability API",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def verify_secret(
    x_api_secret: Optional[str],
    authorization: Optional[str],
) -> None:
    if SHARED_SECRET:
        expected_bearer = f"Bearer {SHARED_SECRET}"
        if x_api_secret != SHARED_SECRET and authorization != expected_bearer:
            raise HTTPException(status_code=401, detail="Unauthorized")


def preprocess_radiograph(image_bytes: bytes) -> np.ndarray:
    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    pil_img = pil_img.resize(IMAGE_SIZE, Image.Resampling.BILINEAR)
    arr = np.asarray(pil_img, dtype=np.float32)
    arr = np.expand_dims(arr, axis=0)
    if model_has_internal_rescaling:
        return arr
    return tf.keras.applications.mobilenet_v2.preprocess_input(arr)


def compute_gradcam_base64(
    keras_model: tf.keras.Model,
    preprocessed_input: np.ndarray,
    class_index: int,
) -> str:
    input_tensor = tf.convert_to_tensor(preprocessed_input, dtype=tf.float32)

    if backbone_layer_name:
        backbone = keras_model.get_layer(backbone_layer_name)
        backbone_idx = next(
            i for i, l in enumerate(keras_model.layers) if l.name == backbone_layer_name
        )
        head_layers = keras_model.layers[backbone_idx + 1 :]

        with tf.GradientTape() as tape:
            x = input_tensor
            for pre_layer in keras_model.layers[1:backbone_idx]:
                x = pre_layer(x, training=False)
            conv_outputs = backbone(x, training=False)
            tape.watch(conv_outputs)
            y = conv_outputs
            for head_layer in head_layers:
                y = head_layer(y, training=False)
            loss = y[:, class_index]

        grads = tape.gradient(loss, conv_outputs)
    else:
        grad_model = tf.keras.models.Model(
            inputs=keras_model.inputs,
            outputs=[keras_model.get_layer(gradcam_target_layer).output, keras_model.output],
        )
        with tf.GradientTape() as tape:
            conv_outputs, predictions = grad_model(input_tensor, training=False)
            loss = predictions[:, class_index]
        grads = tape.gradient(loss, conv_outputs)

    pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
    conv_map = conv_outputs[0]
    heatmap = conv_map @ pooled_grads[..., tf.newaxis]
    heatmap = tf.squeeze(heatmap)
    heatmap = tf.maximum(heatmap, 0) / (tf.math.reduce_max(heatmap) + 1e-8)
    heatmap_np = heatmap.numpy()

    heatmap_resized = cv2.resize(heatmap_np, IMAGE_SIZE)
    heatmap_uint8 = np.uint8(255 * heatmap_resized)
    colored_bgr = cv2.applyColorMap(heatmap_uint8, cv2.COLORMAP_JET)
    colored_rgba = cv2.cvtColor(colored_bgr, cv2.COLOR_BGR2RGBA)

    alpha = np.uint8(np.clip(heatmap_resized * 230, 0, 230))
    colored_rgba[:, :, 3] = alpha

    pil_heat = Image.fromarray(colored_rgba, mode="RGBA")
    buf = io.BytesIO()
    pil_heat.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("utf-8")


@app.get("/health")
def health(
    x_api_secret: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, object]:
    verify_secret(x_api_secret, authorization)
    return {
        "status": "ok" if model is not None else "model_missing",
        "model_loaded": model is not None,
        "model_name": "MobileNetV2 (osteoscan_model.keras · 3-Class)",
        "classes": CLASS_NAMES,
        "gradcam_layer": gradcam_target_layer,
    }


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    x_api_secret: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
) -> Dict[str, object]:
    verify_secret(x_api_secret, authorization)
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="Trained MobileNetV2 model file not loaded on inference server.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty file uploaded.")

    try:
        input_tensor = preprocess_radiograph(image_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image payload: {exc}") from exc

    preds = model.predict(input_tensor, verbose=0)[0]
    if len(preds) != 3:
        raise HTTPException(status_code=500, detail="Model output must have exactly 3 class probabilities.")

    probs = {CLASS_NAMES[i]: float(preds[i]) for i in range(3)}
    top_idx = int(np.argmax(preds))
    predicted_class = CLASS_NAMES[top_idx]

    gradcam_b64 = compute_gradcam_base64(model, input_tensor, top_idx)

    return {
        "predicted_class": predicted_class,
        "probabilities": probs,
        "gradcam_heatmap": gradcam_b64,
        "model_name": "MobileNetV2 (osteoscan_model.keras · 3-Class)",
        "preprocessing": "224x224 RGB [-1, 1]",
    }


@app.post("/predict/fracture")
def predict_fracture_stub() -> None:
    raise HTTPException(
        status_code=501,
        detail="Vertebral fracture detection model is not currently implemented.",
    )
