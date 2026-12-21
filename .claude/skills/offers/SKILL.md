---
name: offers
description: Use when working on the offers entity of job-scraper. Offer list: tabs, filters, statuses, notes, bulk actions, badges, export.
---

# offers

Offer list: tabs, filters, statuses, notes, bulk actions, badges, export.

## Where the code is

Backend (`backend/`):

- api/offers.py
- api/export.py
- api/common.py (filters from the URL), api/offer_page.py (CV match, paging), api/offer_patch.py (PATCH checks)
- scraper/storage/db_read.py (query_offers), db_state.py (update_many, append_note), db_filters.py (filters -> SQL),
  db_conditions.py (shared SQL conditions)
- scraper/parsing/english.py

Frontend: `frontend/src/features/offers/`

## Endpoints

- GET /api/offers, /api/offers/uids, /api/offers/<uid>/text
- PATCH /api/offers/<uid>
- POST /api/offers/<uid>/followup, /api/offers/bulk, /api/seen
- GET /api/export.xlsx

## Watch out

- A new filter touches: `query_offers`, `filters_from_request`, openapi, `types/filters.ts`, `filters/model.ts` (`toParams`, `fitsTab`), `filters/url.ts`, `OfferFilters.tsx` and the mock server's filters `src/test/mock/offerQuery.ts`.
- Notes, statuses and stars are user data – appending must never overwrite a note.
- The Remote tab hides applied offers through `hide_applied`; the tab counter leaves them out too.
- The reviewed filter matches both "Reviewed" and the older Polish "Przejrzane".
- Browsers open one tab per click without the pop-up permission (`hooks/useOpenSelected.ts`).

## Rules

Follow `CLAUDE.md` and the `ai-docs/` files it lists. The ones most often missed:

- Every `if` operand is a named, positive predicate (`is_x`, never `is_not_x`); no nested expressions.
- Frontend: `@/` imports only, no barrel files, no `for` / `while`, no mutation.
- New endpoint -> entry in `backend/api/openapi.yaml`; user-visible change -> `README.md`.

## Verify

- `cd backend && ../.venv/Scripts/python.exe -m pytest -q tests/test_api.py tests/test_api_offers.py tests/test_offer_notes.py tests/test_english.py tests/test_offer_text.py`
- `cd frontend && npx vitest run src/features/offers`, then `npm run typecheck`, `npm run lint`, `npm run format`
  (use an upper-case drive letter: `C:\...`).
- Finish with the full backend and frontend suites.
