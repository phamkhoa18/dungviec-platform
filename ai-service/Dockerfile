FROM python:3.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    AI_SERVICE_HOST=0.0.0.0 \
    AI_SERVICE_PORT=8008 \
    HF_HOME=/data/hf-cache

RUN apt-get update && apt-get install -y --no-install-recommends \
      curl \
      libgl1 \
      libglib2.0-0 \
      tesseract-ocr \
      tesseract-ocr-eng \
      tesseract-ocr-vie \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data/hf-cache

WORKDIR /app/ai-service

COPY requirements.txt ./
RUN pip install --index-url https://download.pytorch.org/whl/cpu "torch>=2.2.0" \
    && sed -e '/^FlagEmbedding/d' -e 's/^opencv-python>=/opencv-python-headless>=/' requirements.txt > /tmp/runtime-reqs.txt \
    && pip install -r /tmp/runtime-reqs.txt \
    && rm -f /tmp/runtime-reqs.txt

COPY . .

EXPOSE 8008

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8008/api/v1/health || exit 1

CMD ["python", "main.py"]
