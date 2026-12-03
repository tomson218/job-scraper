# job-scraper – project rules

Scraper of job offers from Polish job boards + a browser panel (Flask/Python backend, React/TypeScript frontend).
Everything is in **English**: the panel UI (labels, messages for the user), identifiers,
**code comments and docstrings**, test descriptions, scripts and the README. Polish stays only in data that
matches the Polish job boards (expired-offer phrases, cookie buttons, regexes, place names).
Every change ends with passing tests. These rules apply to every session and every agent working in this repository.

## Project structure

```
backend/                  Python 3.10+, Flask, SQLite (data/offers.db), Playwright
  app.py                  entry point
  api/                    HTTP API – one module (Blueprint) per entity: offers.py, meta.py, rules.py, settings.py…
    openapi.yaml          documentation of EVERY endpoint (a test checks code and docs match)
  scraper/                logic: db.py (database + migrations), models.py, geo.py, rules.py, alive.py, runner.py…
    sources/              one job-board adapter = one file (justjoin.py, pracuj.py…)
  tests/                  pytest; test_<area>.py; fixtures in conftest.py (never touch data/)
  config.default.json     default settings (the user's: data/config.json)
frontend/                 React 19 + TypeScript + Vite + TanStack Query + shadcn/ui + Tailwind
  src/app/                layout, routing, providers
  src/features/<feature>/ one folder per panel feature (offers, cv, settings, rules, jobs, meta)
    api/queries/          useXxx.ts – queries (GET), one per file, test next to it: useXxx.test.tsx
    api/mutations/        useXxx.ts – changes (POST/PUT/PATCH/DELETE)
    components/           this feature's components – one component = one file
    hooks/                this feature's hooks (non-API)
    pages/                views mounted in the router
    model/ | filters/ | lib/   pure logic (no React) + *.test.ts tests
    types/                types – one file per concept
  src/shared/             things used by more than one feature (components/ui = shadcn, lib, config)
  src/test/               fixtures, MSW server, render with providers
data/                     user data (database, config.json, CV files) – never commit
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

## Unit tests

- Every new function / endpoint / hook / model logic has a test. Bug fix → first a test that reproduces it.
- Backend: `cd backend && ../.venv/Scripts/python.exe -m pytest -q`. Tests only use a temporary database
  (fixtures from `conftest.py`: `seed`, `client`, `sample_offers`). New endpoint = entry in `api/openapi.yaml`.
- Frontend: `cd frontend && npm test` (Vitest + Testing Library + MSW) and `npm run typecheck`.
  The test sits next to the tested file: `Xxx.test.ts(x)`.
  On Windows run Vitest from a path with an upper-case drive letter (`C:\…`, not `c:\…`) – otherwise Vitest
  loads itself twice and every suite fails with "Vitest failed to find the runner".
- Before finishing, both test suites and the typecheck must pass. Never disable tests to make them "pass".

### Test style

- Test descriptions (`describe` / `it` in the frontend, test function names and docstrings in the backend) are in
  **English**.
- Arrange – Act – Assert: the value under test goes to a variable named **`result`**, the expected value to a variable
  named **`expected`**, and the assertion compares the two. No logic inside `expect(...)`.

  ```ts
  it('stores the data under metaKeys.all', async () => {
  	const { result: hook, client } = renderQueryHook(() => useMeta());
  	await waitFor(() => expect(hook.current.isSuccess).toBe(true));

  	const result = client.getQueryData(metaKeys.all);
  	const expected = hook.current.data;

  	expect(result).toEqual(expected);
  });
  ```

  ```python
  def test_only_b2b_offer_is_rejected(seed):
      uid, = seed(offer(tags=["B2B"]))

      rules.apply(config.load())

      result = db.get_offer(uid)["status"]
      expected = "rejected"
      assert result == expected
  ```

## Frontend rules

### Prettier

Formatting follows `frontend/.prettierrc` (`npm run format`, check: `npm run format:check`):

```json
{
	"$schema": "https://json.schemastore.org/prettierrc",
	"useTabs": true,
	"tabWidth": 4,
	"printWidth": 120,
	"singleQuote": true,
	"jsxSingleQuote": true,
	"arrowParens": "avoid",
	"bracketSameLine": true,
	"endOfLine": "auto"
}
```

### Immutability

- Use methods that return a copy instead of mutating ones: `toSorted` (not `sort`), `toReversed` (not `reverse`),
  `toSpliced` (not `splice`), `with(i, v)` (not `arr[i] = v`), spread / `structuredClone` instead of changing objects.
- Always replace React state with a new object / array.

### Loops

- Prefer `map`, `filter`, `reduce`, `forEach`, `some`, `every`, `find`, `flatMap`.
- **Do not use** `for`, `for…in`, `for…of`, `while`.

### Conditions (frontend)

- Split every compound condition into separate, named functions – one per operand:

  ```ts
  // bad
  if (o.status === 'rejected' || o.alive === 'dead') …
  // good
  const isRejected = (o: Offer) => o.status === 'rejected';
  const isDead = (o: Offer) => o.alive === 'dead';
  if (isRejected(o) || isDead(o)) …
  ```
- Predicate names are always **positive** (`isUser`, `hasSalary`, `isRemote`). Negate at the call site:
  `!isUser(x)` – **never** `isNoUser`, `isNotRemote`, `hasNoSalary`.

### JSX – expressions as simple as possible

- Only simple expressions are allowed inside JSX: a variable, a call without logic, `cond && <X/>`,
  a simple ternary `isSomething ? <A/> : <B/>` whose condition is a single variable / single predicate.
- Anything more complex (several conditions, calculations, string building, `.filter().map()` with logic, nested
  ternaries) is extracted before `return` into a named variable or function, and JSX uses only that name.

  ```tsx
  // bad
  {r.samples.length > 0 && <span>{r.samples.map(s => `${s.title} (${s.company})`).join(' · ')}{r.count > 5 ? ' …' : ''}</span>}
  // good
  const samplesText = formatSamples(r);
  const hasSamples = r.samples.length > 0;
  …
  {hasSamples && <span>{samplesText}</span>}
  ```

### No nested expressions

- Never nest expressions (a ternary inside a ternary, logic inside an argument of another call) – extract a named
  helper function or variable. ESLint rejects nested ternaries (`no-nested-ternary`).
- ESLint (`npm run lint`) also runs the recommended JavaScript and React Hooks rules.

### Imports

- **No barrel files** (ESLint warns: `npm run lint`, rules `barrel-files/*`) – do not create `index.ts` files that only re-export. Import directly from the source file:
  `import { useMeta } from '@/features/meta/api/queries/useMeta'`.
  (Enforced by `src/test/imports.test.ts` – the test fails if any `index.ts` appears in `src/`.)
- Only the `@/…` alias, no relative imports `./` `../` (enforced by `src/test/imports.test.ts`).

### Other (frontend)

- TypeScript `strict`, no `any`; API response types live in `types/`, fields reuse model types instead of copying them.
- Talk to the API only through TanStack Query hooks in `api/`; components never call `http` directly.
- Accessibility: semantic elements, `aria-label` on icon buttons.

## Backend rules

### SOLID

- **S** – single responsibility: an API module only parses the request and returns the response, logic lives in
  `scraper/`, SQL in `db.py` / `db_*.py` (or in the entity's module). A function does one thing.
- **O** – extend without modifying: a new job board = a new file in `sources/` subclassing `Source`;
  a new rule condition = a new predicate appended to `rules_match.CONDITIONS`, without rewriting the existing ones.
- **L** – `Source` subclasses keep the `search()` / `parse()` contract (same input and output types).
- **I** – small, specialised functions and parameters; do not pass the whole `cfg` when two fields are needed.
- **D** – pass dependencies as parameters (e.g. `ctx`, `session`, `cfg`) so tests can replace them.

### Conditions (backend)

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

### Other (backend)

- Type hints everywhere, `from __future__ import annotations`.
- Database schema changes: new column in `NEW_COLUMNS`, bump `SCHEMA_VERSION` (`db_schema.py`) + a `_migrate_vN` function (`db_migrations.py`),
  a migration test. User data (statuses, notes, stars) must never be lost.
- Messages for the user in English; logs understandable without knowing the code.
- The scraper never logs into the user's accounts and keeps pauses between requests.

## Before handing work over

1. Backend and frontend tests pass, `npm run typecheck` and `npm run lint` report nothing, `npm run format` has been run.
2. New endpoints are described in `openapi.yaml`; user-visible changes in `README.md`.
3. A short summary: what changed, where, how it was verified, what is left to do.

## Helping the user with job applications

When the user asks for help judging offers, writing a cover letter or preparing for an interview, read
`data/requirements.md` first (written by the panel's **Wymagania** view) – it holds their minimum salary, accepted
contracts, work modes, commute limit and preferences. Treat it as private data: never send it to outside services.

## Delegating to subagents – choose the model by difficulty

When work is handed to a subagent (e.g. `claudiola`, see `.claude/agents/claudiola.md`), pass the model explicitly,
matched to the task – cheaper models for easy work, stronger ones for hard work:

| Task | Examples | Model |
|---|---|---|
| Mechanical, clear pattern | translating comments, rewriting tests to `result` / `expected`, renames, import fixes, formatting | `haiku` |
| Typical development | a new filter, endpoint or component with tests | `sonnet` |
| Hard, design decisions | new subsystems (rules engine, travel / geocoding), database migrations, tricky debugging, cross-cutting refactors | `opus` |

- Pick the tier per task before delegating and say which model was used in the progress note.
- Independent parts can run in parallel (one agent per folder / area) – each agent stays in its own scope.
- The main conversation's model is the user's choice (`/model`); suggest switching only before a long stretch of
  easy or hard work.
