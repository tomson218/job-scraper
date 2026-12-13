# Backend: Flask API + scraper (Playwright / Chromium).
# Build from the project root:  docker compose build backend
FROM python:3.13-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUTF8=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    TZ=Europe/Warsaw

WORKDIR /app/backend

# Dependencies first (a separate layer – rebuilt only when requirements.txt changes).
# The browser for Playwright (job boards with bot protection): in a container it always runs without a window,
# so the "chromium headless shell" (--only-shell) is enough instead of the full Chromium – a much smaller image.
COPY requirements.txt .
# libatomic1: needed by the Node.js bundled with Playwright (missing in the slim image – "playwright install" crashes).
RUN apt-get update \
 && apt-get install -y --no-install-recommends libatomic1 \
 && pip install -r requirements.txt "gunicorn>=23" \
 && playwright install --with-deps --only-shell chromium \
 && rm -rf /var/lib/apt/lists/* /root/.cache /tmp/*

COPY . .

# All data (offers.db, config.json, CV files) lives in /data – docker-compose.yml mounts the ./data folder here.
# A container has no screen, so the browser is always headless.
ENV JOBS_DATA_DIR=/data \
    JOBS_FORCE_HEADLESS=1

RUN useradd --create-home --uid 10001 app \
 && mkdir -p /data \
 && chown app:app /data
USER app
VOLUME ["/data"]
EXPOSE 5055

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:5055/api/health', timeout=4).status == 200 else 1)"

# ONE worker (process) with threads: the fetch state (RUNNER) and its log are kept in the process memory,
# so several workers would show different statuses. Long timeout – the Excel export / CV match calculation.
CMD ["gunicorn", "--bind", "0.0.0.0:5055", "--workers", "1", "--threads", "8", "--timeout", "300", \
     "--access-logfile", "-", "app:app"]
