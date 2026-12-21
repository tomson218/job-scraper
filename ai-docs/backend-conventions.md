# Backend conventions

## Folders

```
backend/                  Python 3.13, Flask, SQLite (data/offers.db), Playwright
  app.py                  entry point
  api/                    HTTP API – one module (Blueprint) per entity: offers.py, meta.py, rules.py, settings.py…
    openapi.yaml          documentation of EVERY endpoint (a test checks code and docs match)
  scraper/                logic, one package per area – a new module goes into the package of its area:
    storage/ settings/ accounts/ parsing/ web/ jobs/ cv/ rules/ insights/ offers/ common/
    sources/              one job-board adapter = one file (justjoin.py, pracuj.py…)
  tests/                  pytest; test_<area>.py; fixtures in conftest.py (never touch data/)
  config.default.json     default settings (the user's: data/config.json)
```

## Tidy folders and files

- One file = one responsibility (one component, one hook, one concept in types). A file grows past ~250 lines →
  split it.
- New code goes into the existing folder with the same role. Do not create loose files in the root of `src/` or
  `backend/`.
- **A function used in one file** stays in that file (private, not exported).
- **A function used in two or more places** moves to a `common/` folder in the nearest shared parent
  (e.g. `src/features/offers/common/`; when different features use it – `src/shared/common/`;
  in the backend – `backend/scraper/common/` or `backend/api/common.py`).
- File names: frontend – components `PascalCase.tsx`, hooks `useXxx.ts`, everything else `camelCase.ts`;
  backend – `snake_case.py`.
- Remove dead code, unused imports and temporary files.

## SOLID

- **S** – single responsibility: an API module only parses the request and returns the response, logic lives in
  `scraper/`, SQL in `scraper/storage/db.py` / `db_*.py` (or in the entity's module). A function does one thing.
- **O** – extend without modifying: a new job board = a new file in `sources/` subclassing `Source`;
  a new rule condition = a new predicate appended to `rules_match.CONDITIONS`, without rewriting the existing ones.
- **L** – `Source` subclasses keep the `search()` / `parse()` contract (same input and output types).
- **I** – small, specialised functions and parameters; do not pass the whole `cfg` when two fields are needed.
- **D** – pass dependencies as parameters (e.g. `ctx`, `session`, `cfg`) so tests can replace them.

## Conditions (backend)

- Every operand of an `if` condition is a separate, named function (predicate) with a **positive** name:

  ```python
  # bad
  if o["status"] == "new" and not o["starred"]:
  # good
  def is_new(o) -> bool: return o["status"] == "new"
  def is_starred(o) -> bool: return bool(o["starred"])
  if is_new(o) and not is_starred(o):
  ```
- Never `is_not_x` / `has_no_x` – negate with `not is_x(...)`.
- **Cyclomatic complexity of every function and method is at most 6** (radon; `tests/test_complexity.py` fails above it,
  with no exceptions). Each `if` / `elif`, loop, `except`, ternary, `and` / `or` and comprehension `for` / `if` adds 1.
  Ways to stay under: a predicate for a compound condition, a small helper per step, a table of
  `(check, result)` pairs or a dict instead of an `if` / `elif` chain (`api/export._FORMATS`,
  `storage/db_filters._FILTERS`), `x or ""` and comprehensions moved into a named helper.

## Other (backend)

- Type hints everywhere, `from __future__ import annotations`.
- Imports between scraper packages are absolute: `from scraper.storage import db`,
  `from scraper.parsing.models import Offer`; relative imports only inside `sources/` (`from .base import Source`).
- Database schema changes: new column in `NEW_COLUMNS`, bump `SCHEMA_VERSION` (`db_schema.py`) + a `_migrate_vN` function (`db_migrations.py`)
  registered in `db.MIGRATIONS`, a migration test. User data (statuses, notes, stars) must never be lost.
- An account's offer status comes from `db.offers_of`: `expired` is computed there (`db.EXPIRED_STATUS_SQL` – the offer
  is gone and the account had it as new / interesting), never stored. Queries of "open" offers leave out
  `('rejected','hidden','expired')`.
- Files belong in the database as BLOBs (e.g. `cv_files`), not in `data/` folders – a database backup then includes them.
- Messages for the user in English; logs understandable without knowing the code.
- The scraper never logs into the user's accounts and keeps pauses between requests.
