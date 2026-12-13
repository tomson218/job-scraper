---
name: market
description: Use when working on the market entity of job-scraper. Skill gap report: what offers ask for vs the CVs.
---

# market

Skill gap report: what offers ask for vs the CVs.

## Where the code is

Backend (`backend/`):

- api/market.py
- scraper/insights/market.py
- scraper/parsing/skills.py

Frontend: `frontend/src/features/market/`

## Endpoints

- GET /api/market/skills

## Watch out

- Rejected and hidden offers are not part of the report.

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_market.py`
- `cd frontend && npx vitest run src/features/market`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
