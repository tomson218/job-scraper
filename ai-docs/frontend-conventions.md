# Frontend conventions

## Folders

```
frontend/                 React 19 + TypeScript + Vite + TanStack Query + shadcn/ui + Tailwind
  src/app/                layout, routing, providers
  src/features/<feature>/ one folder per panel feature (offers, cv, requirements, rules, settings, market, jobs, meta)
    api/queries/          useXxx.ts – queries (GET), one per file, test next to it: useXxx.test.tsx
    api/mutations/        useXxx.ts – changes (POST/PUT/PATCH/DELETE)
    components/           this feature's components – one component = one file
    hooks/                this feature's hooks (non-API)
    pages/                views mounted in the router
    model/ | filters/ | lib/   pure logic (no React) + *.test.ts tests
    types/                types – one file per concept
  src/shared/             things used by more than one feature (components/ui = shadcn, lib, config)
  src/test/               fixtures, MSW server (state: mockDb.ts, endpoints: mock/), render with providers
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
- **No file is longer than 250 lines** (every `.ts` / `.tsx` in `src/`, tests included; `src/test/fileLength.test.ts` fails above it). A longer file
  is split by responsibility into smaller modules – never into a barrel that re-exports them.

## Prettier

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

## Immutability

- Use methods that return a copy instead of mutating ones: `toSorted` (not `sort`), `toReversed` (not `reverse`),
  `toSpliced` (not `splice`), `with(i, v)` (not `arr[i] = v`), spread / `structuredClone` instead of changing objects.
- Always replace React state with a new object / array.

## Loops

- Prefer `map`, `filter`, `reduce`, `forEach`, `some`, `every`, `find`, `flatMap`.
- **Do not use** `for`, `for…in`, `for…of`, `while`.

## Conditions (frontend)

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

## JSX – expressions as simple as possible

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

## No nested expressions

- Never nest expressions (a ternary inside a ternary, logic inside an argument of another call) – extract a named
  helper function or variable. ESLint rejects nested ternaries (`no-nested-ternary`).
- ESLint (`npm run lint`) also runs the recommended JavaScript and React Hooks rules.

## Imports

- **No barrel files** (ESLint warns: `npm run lint`, rules `barrel-files/*`) – do not create `index.ts` files that only re-export. Import directly from the source file:
  `import { useMeta } from '@/features/meta/api/queries/useMeta'`.
  (Enforced by `src/test/imports.test.ts` – the test fails if any `index.ts` appears in `src/`.)
- Only the `@/…` alias, no relative imports `./` `../` (enforced by `src/test/imports.test.ts`).

## Texts (English / Polish)

- Every text the user sees goes through `t()` from `@/shared/translations/translate`: `t('Save')`,
  `t('Fetching: {name}', { name })`. The English text is the key; its Polish version goes into
  `src/shared/translations/pl/<area>.ts` (common, offers, cv, settings, insights, categories). A key missing there fails the type check.
- Counted texts: `t('{count} offer|{count} offers', { count })` – English `one|other`, Polish `one|few|many`
  (`'{count} oferta|{count} oferty|{count} ofert'`). A test checks the three forms and the `{parameters}`.
- Call `t()` while rendering, never at module level. Constant lists keep English keys typed as `TextKey` and are
  translated where they are shown: `t(STATUS_LABEL[status])`. Labels that come with the data (e.g. contract names from
  `/api/meta`) go through `label()`, which translates only what the dictionary knows.
- Dates and numbers: `toLocaleString(locale())` from `@/shared/translations/language`, not a fixed `'en-GB'`.
- Tests run in English (`setup.ts` resets the language); switch with `setLanguage('pl')` to test Polish.

## Other (frontend)

- TypeScript `strict`, no `any`; API response types live in `types/`, fields reuse model types instead of copying them.
- Talk to the API only through TanStack Query hooks in `api/`; components never call `http` directly.
- Accessibility: semantic elements, `aria-label` on icon buttons.
- Form controls are shadcn/ui components, never raw tags: `Button`, `Input`, `Label`, `Textarea`, `Checkbox`/`CheckField`,
  `Switch`/`SwitchRow`, and for a drop-down `OptionSelect` (`@/shared/components/OptionSelect` – a shadcn `Select` from an
  options list, `''` allowed) or `Select` itself. ESLint rejects `<button>`, `<input>`, `<label>`, `<select>`, `<option>`
  and `<textarea>` outside `src/shared/components/ui/`. In tests pick an option with `chooseOption(user, label, option)`.
- HTML5 semantics over `<div>`: `header`, `main`, `section`, `fieldset` (a row of controls), `figure`, `table` – no `<div>` in components.
- Repeated layout lives in one place, `src/styles/layout.css` (`@layer components`): `page`, `page-width`, `stack-*`, `cluster`,
  `field-row`, `text-hint`, `data-table`, `sticky-bar`… Use these classes instead of repeating Tailwind utility strings, so the
  look of the whole app can be changed by editing that one file.
