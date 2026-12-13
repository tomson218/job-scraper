---
name: cv
description: Use when working on the cv entity of job-scraper. CV profiles, uploaded CV files, skill extraction and match score.
---

# cv

CV profiles, uploaded CV files, skill extraction and match score.

## Where the code is

Backend (`backend/`):

- api/cv.py
- scraper/cv/cv_files.py
- scraper/cv/fit.py
- scraper/parsing/skills.py
- scraper/cv/cv_details.py, scraper/cv/cv_tailor.py, scraper/cv/cv_docx.py (a CV tailored to an offer, Word file)

Frontend: `frontend/src/features/cv/`

## Endpoints

- POST /api/cv/extract
- POST, GET, DELETE /api/cv/<profile_id>/file
- GET (preview), POST (.docx) /api/cv/tailor/<uid>

## Watch out

- Files live in `data/cv/<profile id>/` – private, never commit or send anywhere.
- The CV view saves only `cv_profiles` and `cv_details`; it must not overwrite other settings.
- A tailored CV contains only skills from the profile or ticked by the user – never add offer skills on its own.

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_cv_and_bulk.py`
- `cd frontend && npx vitest run src/features/cv`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
