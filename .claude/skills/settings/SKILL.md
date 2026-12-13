---
name: settings
description: Use when working on the settings entity of job-scraper. User settings (data/config.json) and e-mail notifications.
---

# settings

User settings (data/config.json) and e-mail notifications.

## Where the code is

Backend (`backend/`):

- api/settings.py
- api/notify.py
- scraper/settings/config.py
- scraper/jobs/notify.py
- config.default.json

Frontend: `frontend/src/features/settings/`

## Endpoints

- GET, PUT /api/config
- POST /api/notify/test

## Watch out

- PUT saves only known fields; unknown ones are ignored.
- The SMTP password is never returned to the panel.
- `data/config.json` is user data – change defaults in `config.default.json`.

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_notify.py tests/test_docs_and_storage.py`
- `cd frontend && npx vitest run src/features/settings`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
