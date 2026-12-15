# OSTEOSCAN AI — Python FastAPI Inference Service

This service hosts your separately trained Google Colab **MobileNetV2** TensorFlow/Keras model (trained on the 351-image 3-class spinal X-ray dataset: `Normal`, `Osteopenia`, `Osteoporosis`) and computes authentic **Grad-CAM** heatmaps.

## Setup & Run

```bash
cd inference_service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Place your trained Colab model at:
mkdir -p models
cp /path/to/mobilenetv2_osteoporosis.keras models/mobilenetv2_osteoporosis.keras

# Optional shared secret matching FASTAPI_SHARED_SECRET in Node.js server
export FASTAPI_SHARED_SECRET="your-shared-secret"

uvicorn app:app --host 0.0.0.0 --port 8000
```

## Connecting to OSTEOSCAN AI Web App

- **Local development**: Set `FASTAPI_INFERENCE_URL=http://127.0.0.1:8000` in the Node.js environment.
- **Remote / Cloud Run / Colab HTTPS tunnel**: Enter your `https://...` inference URL in **Settings → AI Inference Service**.
