# Backend: Flask API + scraper (Playwright / Chromium).
# Budowanie z głównego folderu:  docker compose build backend
FROM python:3.13-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUTF8=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    TZ=Europe/Warsaw

WORKDIR /app/backend

# Najpierw zależności (osobna warstwa – przebudowuje się tylko przy zmianie requirements.txt).
# Chromium + biblioteki systemowe dla Playwright (portale z ochroną antybotową).
COPY requirements.txt .
RUN pip install -r requirements.txt "gunicorn>=23" \
 && playwright install --with-deps chromium \
 && rm -rf /var/lib/apt/lists/*

COPY . .

# Dane (SQLite) i config.json w wolumenie /data; w kontenerze nie ma ekranu, więc przeglądarka zawsze headless.
ENV JOBS_DATA_DIR=/data \
    JOBS_CONFIG_PATH=/data/config.json \
    JOBS_FORCE_HEADLESS=1

RUN useradd --create-home --uid 10001 app \
 && mkdir -p /data \
 && chown app:app /data
USER app
VOLUME ["/data"]
EXPOSE 5055

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:5055/api/health', timeout=4).status == 200 else 1)"

# JEDEN worker (proces) z wątkami: stan pobierania (RUNNER) i jego log są trzymane w pamięci procesu,
# więc kilka workerów pokazywałoby różne statusy. Długi timeout – eksport do Excela / liczenie dopasowania CV.
CMD ["gunicorn", "--bind", "0.0.0.0:5055", "--workers", "1", "--threads", "8", "--timeout", "300", \
     "--access-logfile", "-", "app:app"]
