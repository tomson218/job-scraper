---
name: rules
description: Use when working on the rules entity of job-scraper. Automatic rules and blacklists: preview, apply, undo.
---

# rules

Automatic rules and blacklists: preview, apply, undo.

## Where the code is

Backend (`backend/`):

- api/rules.py
- scraper/rules/rules.py (database: preview, apply, undo)
- scraper/rules/rules_match.py (conditions)
- scraper/rules/rules_config.py (cleaning the config)

Frontend: `frontend/src/features/rules/`

## Endpoints

- POST /api/rules/preview, /api/rules/apply, /api/rules/undo

## Watch out

- A new condition is a new predicate appended to `rules_match.CONDITIONS` – do not rewrite existing ones.
- Rules touch only offers the user has not changed (status new, not starred).

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_rules.py tests/test_location_filters.py`
- `cd frontend && npx vitest run src/features/rules`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
