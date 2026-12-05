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
# Przeglądarka dla Playwright (portale z ochroną antybotową): w kontenerze zawsze działa bez okna,
# więc wystarczy sam „chromium headless shell” (--only-shell) zamiast pełnego Chromium – dużo mniejszy obraz.
COPY requirements.txt .
# libatomic1: needed by the Node.js bundled with Playwright (missing in the slim image – "playwright install" crashes).
RUN apt-get update \
 && apt-get install -y --no-install-recommends libatomic1 \
 && pip install -r requirements.txt "gunicorn>=23" \
 && playwright install --with-deps --only-shell chromium \
 && rm -rf /var/lib/apt/lists/* /root/.cache /tmp/*

COPY . .

# Wszystkie dane (offers.db, config.json, pliki CV) w /data – docker-compose.yml podmontowuje tu folder ./data.
# W kontenerze nie ma ekranu, więc przeglądarka zawsze headless.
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

# JEDEN worker (proces) z wątkami: stan pobierania (RUNNER) i jego log są trzymane w pamięci procesu,
# więc kilka workerów pokazywałoby różne statusy. Długi timeout – eksport do Excela / liczenie dopasowania CV.
CMD ["gunicorn", "--bind", "0.0.0.0:5055", "--workers", "1", "--threads", "8", "--timeout", "300", \
     "--access-logfile", "-", "app:app"]
