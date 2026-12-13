---
name: requirements
description: Use when working on the requirements entity of job-scraper. What the user expects from a job: hard requirements, preferences, the Markdown copy.
---

# requirements

What the user expects from a job: hard requirements, preferences, the Markdown copy.

## Where the code is

Backend (`backend/`):

- api/requirements.py
- api/settings.py (saving, PUT /api/config)
- scraper/offers/requirements.py

Frontend: `frontend/src/features/requirements/`

## Endpoints

- GET /api/requirements.md
- PUT /api/config (key `requirements`)

## Watch out

- `data/requirements.md` is private – never send it to outside services.
- Offers are only marked, never rejected automatically; unknown data is never a mismatch.

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_requirements.py`
- `cd frontend && npx vitest run src/features/requirements`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
