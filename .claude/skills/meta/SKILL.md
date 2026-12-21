---
name: meta
description: Use when working on the meta entity of job-scraper. Panel metadata: filter dictionaries, counters, CV profile names, recent runs.
---

# meta

Panel metadata: filter dictionaries, counters, CV profile names, recent runs.

## Where the code is

Backend (`backend/`):

- api/meta.py
- api/health.py
- scraper/storage/db_read.py (stats)

Frontend: `frontend/src/features/meta/`

## Endpoints

- GET /api/meta, /api/health

## Watch out

- Many views read `useMeta` – a changed field needs `types/meta.ts` / `types/stats.ts` and the mock server updated.

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_api.py tests/test_api_settings.py`
- `cd frontend && npx vitest run src/features/meta`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
