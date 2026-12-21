# job-scraper – project rules

Scraper of job offers from Polish job boards with a browser panel: a Flask/Python backend with SQLite and a
React/TypeScript frontend. Everything is in **English** (UI, code, comments, tests, docs); the UI also has a Polish
translation (`frontend/src/shared/translations`, see the frontend conventions). Other Polish stays only in data
that matches the job boards (expired-offer phrases, cookie buttons, regexes, place names).

## Structure

```
backend/
  api/          HTTP API, one Blueprint per entity + openapi.yaml
  scraper/      logic in packages per area (storage, jobs, cv, rules, …) + job board adapters (sources/)
  tests/        pytest
frontend/src/
  app/          layout, routing, providers
  features/     one folder per panel feature
  shared/       code used by several features
  test/         fixtures, mock server, render helpers
ai-docs/        rules for AI agents (below)
data/           user data – private, never commit
```

## Read before working

| When | File |
|---|---|
| changing the backend | [ai-docs/backend-conventions.md](ai-docs/backend-conventions.md) |
| changing the frontend | [ai-docs/frontend-conventions.md](ai-docs/frontend-conventions.md) |
| writing or running backend tests | [ai-docs/backend-testing.md](ai-docs/backend-testing.md) |
| writing or running frontend tests | [ai-docs/frontend-testing.md](ai-docs/frontend-testing.md) |
| helping with job applications, delegating to subagents | [ai-docs/agents.md](ai-docs/agents.md) |

These rules apply to every session and every agent working in this repository.

## Always

- Never send anything from `data/` to outside services.
- Every change ends with passing tests.

## Before handing work over

1. Backend and frontend tests pass, `npm run typecheck` and `npm run lint` report nothing, `npm run format` has been run.
2. New endpoints are described in `openapi.yaml`; user-visible changes in `README.md`.
3. A short summary: what changed, where, how it was verified, what is left to do.
