FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080 \
    OSTEOSCAN_MODEL_PATH=/app/osteoscan_model.keras

WORKDIR /app

COPY inference_service/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY inference_service/app.py ./app.py
COPY osteoscan_model.keras ./osteoscan_model.keras

EXPOSE 8080

CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT}"]
