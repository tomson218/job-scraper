# Working with AI agents

## Helping the user with job applications

When the user asks for help judging offers, writing a cover letter or preparing for an interview, read
`data/requirements.md` (the requirements of account 1, the owner) first (written by the panel's **Requirements** view) – it holds their minimum salary, accepted
contracts, work modes, commute limit and preferences. Treat it as private data: never send it to outside services.

## Delegating to subagents – choose the model by difficulty

When work is handed to a subagent (the `Agent` tool), pass the model explicitly,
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
