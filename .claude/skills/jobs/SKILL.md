---
name: jobs
description: Use when working on the jobs entity of job-scraper. Background jobs: scraping, online check, commute computing, progress; job board adapters.
---

# jobs

Background jobs: scraping, online check, commute computing, progress; job board adapters.

## Where the code is

Backend (`backend/`):

- api/jobs.py
- scraper/jobs/runner.py (the job), fetch_source.py (one board: fetch, filter, save), run_options.py (what a run does)
- scraper/jobs/alive.py (one offer's verdict), alive_run.py (the whole check), alive_page.py, employer_link.py
- scraper/jobs/travel.py (geocoding, routes), travel_places.py (places read from a location)
- scraper/parsing/geo.py, regions.py (the city and region data)
- scraper/storage/cache.py (optional Redis: search results per board and phrase, expired offer URLs)
- scraper/sources/

Frontend: `frontend/src/features/jobs/`

## Endpoints

- POST /api/scrape, /api/alive, /api/travel, /api/scrape/stop
- GET /api/scrape/status

## Watch out

- Only one job runs at a time.
- A new job board = a new file in `sources/` subclassing `Source` (`search()` / `parse()`).
- Never log into the user's accounts; keep pauses between requests.
- Polish page phrases (expired offer, cookie buttons) are matching data – do not translate them.
- Tests never go online.
- `Source.fetch` reads phrases through `ctx.cache` – an adapter's `search()` must not keep state between calls,
  or cached runs behave differently. The cache is off without `REDIS_URL`; tests use fakeredis.

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_parsers.py tests/test_board_parsers.py tests/test_olx_adapter.py tests/test_board_adapters.py tests/test_cbop.py tests/test_travel.py`
- `cd frontend && npx vitest run src/features/jobs`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
