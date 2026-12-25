# ---------------------------------------------------------------------
# AI Prompt Injection Firewall image (gateway and admin console)
#
# One image runs both services:
#   gateway    uvicorn src.main:app        (proxy and inspection, port 8000)
#   dashboard  uvicorn src.admin.app:app   (admin console, port 8501)
#
# Air-gapped operation: everything needed to inspect traffic is inside the
# image and nothing is downloaded at start. Node is used only to build the
# console; it is not part of the final image.
#
# Layer 3 is the exception: its model runs OUTSIDE this container and is
# called over HTTP at LAYER3_BASE_URL. "localhost" inside the container is
# the container itself.
# ---------------------------------------------------------------------

# --- 1. Build the React console ---------------------------------------
FROM node:22-alpine AS console
WORKDIR /ui
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# --- 2. Collect application files and fix permissions -----------------
# Done in a throwaway stage: running chmod in the final image would store a
# second copy of the 700 MB model.
FROM python:3.11-slim AS files
WORKDIR /out
COPY src/ ./src/
COPY config/ ./config/
COPY scripts/ ./scripts/
RUN set -eu; \
    for f in src/models/classifier.onnx src/models/tokenizer/tokenizer.json; do \
        if [ ! -s "$f" ]; then \
            echo "ERROR: Layer 2 model file is missing or empty: $f" >&2; \
            echo "Download it first (see src/models/README.md)." >&2; \
            exit 1; \
        fi; \
    done; \
    chmod -R a+rX /out; \
    mkdir /models; mv src/models/* /models/

# --- 3. Runtime -------------------------------------------------------
FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ADMIN_STATIC_DIR=/app/web
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && groupadd --gid 10001 firewall \
    && useradd --uid 10001 --gid firewall --no-create-home --shell /usr/sbin/nologin firewall

# The model has its own layer, so code changes do not rewrite it.
COPY --from=files /models/ ./src/models/
COPY --from=files /out/ ./
COPY --from=console /ui/dist/ ./web/

RUN mkdir /app/runtime \
    && cp /app/config/firewall.yaml /app/runtime/firewall.yaml \
    && chown -R 10001:10001 /app/runtime
USER firewall

EXPOSE 8000 8501

# start-period is generous: startup loads and warms up the ONNX model.
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/healthz', timeout=2)"

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
