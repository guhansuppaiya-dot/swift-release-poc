# Research: POC 12 – Frontend Foundation

**Feature**: `002-frontend-foundation` | **Date**: 2026-11-30 (re-planned 2026-12-01)

**Re-plan 2026-12-01**: R1, R4, R5, R10, R11 and R12 updated for the stack decision (AG Grid →
TanStack Table v9; Playwright, MSW and `@hey-api/openapi-ts` removed; constitution v1.1.0). The
code in `src/frontend` is the source of truth.
**Method**: npm registry (latest versions checked 2026-11-30), the existing POC 1 code base and
findings (`specs/001-databricks-app-baseline/evidence/findings.md`), the architecture workbook
(AD-04/20/21/23/24, NFR-001/024, release-case state machine, `release_case` draft model), and
the frontend matrix. Items marked **VERIFY** are confirmed during implementation, with evidence.

---

## R1. Versions: keep POC 1's toolchain majors, add the stack libraries at current versions

- **Decision**: Keep the toolchain already in `src/frontend/package.json`: Vite 6, Vitest 4,
  TypeScript ~5.8, React 19.3, Tailwind 4.3, TanStack Query 5. Add at their current majors:

  | Library | Version line | Purpose |
  |---|---|---|
  | `@tanstack/react-router` + `@tanstack/router-plugin` | 1.17x | Routing, type-safe search params, code splitting |
  | `zustand` | 5.x | UI preference store (persist) |
  | `@tanstack/react-table` | 9.x | Worklist table, headless (R4). Replaces AG Grid (2026-12-01) |
  | `react-hook-form` + `@hookform/resolvers` + `zod` | 7.x / 7.x / 4.x | Decision form + schemas |
  | `axios` | 1.x | HTTP client used by the typed client (R5) |
  | shadcn/ui (`shadcn` CLI 4.x, dev-time only) + `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge` | — | Accessible components copied into the repo |
  | `lucide-react` | latest | Icons |
  | `date-fns` | 4.x | UTC → local formatting (AD-24) |
  | `lighthouse` (dev) | 12.x | Accessibility score (SC-003) |

  Removed on 2026-12-01: `ag-grid-community`, `ag-grid-react`, `@hey-api/openapi-ts`, `msw`,
  `@playwright/test`. Deferred: `@tanstack/react-virtual` (R4).

- **Rationale**: Upgrading Vite and Vitest to the latest majors (8 / 5) is unrelated to the POC
  hypothesis (Principle VII). The router plugin supports Vite 6. **VERIFY**: `npm install`
  resolves without peer conflicts, and `npm audit` shows no high or critical issues (as in POC 1).
- **Alternatives**: React Router (rejected: the matrix chose TanStack Router for type-safe search
  params); Redux Toolkit (too heavy for UI preferences only).

## R2. State model: three places, each with one job

- **Decision**:
  - **Server state** → TanStack Query: cases, summary, facets, case detail, identity. Query
    options come from the typed client (R5). `placeholderData: keepPreviousData` on the
    worklist, so the old page stays visible while the next one loads (no flashing).
  - **URL state** → TanStack Router search params: worklist page, page size, sort, order,
    filters. These are the single source of truth for the worklist view (FR-010). Validated with
    a Zod schema using `.catch()` defaults, so invalid values fall back silently and the URL is
    rewritten (edge case).
  - **UI preferences** → Zustand store with `persist` middleware (`localStorage`, key
    `swift-ui`): `theme: light|dark|system`, `sidebarCollapsed: boolean`. Storage access is
    wrapped so blocked storage falls back to in-memory state with no errors (edge case).
- **Rationale**: This matches the frontend matrix ("TanStack Query + Zustand") without storing
  the same state twice. Keeping the worklist state in the URL gives deep links and the back button
  for free (FR-006, FR-011).
- **Alternatives**: Keep the worklist filters in Zustand (rejected: breaks shareable addresses);
  Router loaders for all data (kept small: loaders prefetch via `queryClient.ensureQueryData`, and
  components read with Query).

## R3. Routing: file-based TanStack Router with automatic code splitting

- **Decision**: `@tanstack/router-plugin/vite` with `autoCodeSplitting: true`. Routes:
  `__root.tsx` (shell, error and not-found components), `index.tsx` (Home), `worklist.tsx`
  (search schema), `cases.$caseId.tsx` (detail). Breadcrumbs come from a `staticData.crumb` on
  each route, read with `useMatches()`. Default `pendingMs: 300` gives the loading state after
  300 ms (edge case).
- **Rationale**: Type-safe links and search params; code splitting keeps the worklist and detail
  code out of the Home bundle. Deep links already work on the server: POC 1's FastAPI catch-all returns
  `index.html` for any non-`/api` path (POC 1 research R7).
- **VERIFY**: the deployed app serves `/worklist?status=Posted` and `/cases/<id>` directly (V-check
  P2 in `contracts/verify-cli.md`).
- **Alternatives**: code-based route tree (more boilerplate, no automatic splitting).

## R4. Worklist table: TanStack Table v9, headless, over one server page

- **Decision** (2026-12-01, replaces AG Grid Community): `useTable` from `@tanstack/react-table`
  9 with `tableFeatures({ rowSortingFeature })` renders only the current page's rows (`data` = one
  API page, default 50 rows, options 25/50/100). The markup is the shadcn `Table` components, so
  styling and dark mode come from the app's tokens. Paging, sort and filter live outside the table:
  - **Sorting**: `manualSorting: true`, `sortDescFirst: false`, no sorted row model, so the table
    never re-sorts locally. `state.sorting` is derived from the URL; `onSortingChange` writes the
    URL. A header button cycles asc → desc → none and sets `aria-sort` on the column header.
  - **Filters**: a filter bar of shadcn `Select` controls (status, bucket, plant, vendor) and a
    debounced (300 ms) search input above the table.
  - **Paging**: our own pager (first, previous, page x of y, next, last, page size).
  - **Rows**: `getRowId` = `case_id`. Each row is focusable (`tabIndex=0`), and row click or Enter
    → `navigate({ to: '/cases/$caseId' })`. The table has `role="grid"`, cells `role="gridcell"`,
    rows `data-row-index` (contracts/ui-routes.md).
  - **Rows-ready hook**: the wrapper's `data-query-key` is set to the current query key after the
    rows render (kept for tests and manual timing; see R10).
- **Rationale**: free (MIT), no licence decision; headless, so it matches the shadcn/Tailwind look
  without a second theming system; small bundle. Every page change stays one request (FR-008).
- **TanStack Virtual: deferred**. A page has at most 100 rows, so all rows are rendered.
  Virtualisation adds complexity and renders no rows in jsdom (breaks component tests). Revisit
  for POC 8 volume work if pages grow.
- **Rapid typing (edge case)**: query keys include all params. TanStack Query discards out-of-date
  results and shows only the latest key; the debounce limits requests.
- **Alternatives**: AG Grid Community (the original AD-04 choice; replaced: Enterprise licence
  needed for server-side row model and Excel export, and its own theming fights shadcn);
  TanStack Table v8 `useReactTable` (superseded by v9 `useTable`).

## R5. API contract and hand-maintained client

- **Decision** (2026-12-01, replaces client generation with `@hey-api/openapi-ts`):
  - FastAPI is the source of truth for the API (`contracts/openapi-cases.yaml`, `/openapi.json` on
    the running app).
  - The typed client in `src/frontend/src/client/` (types, sdk functions, axios client, TanStack
    Query options) was generated once and is now **committed and maintained by hand**. There is no
    `gen:api` script, `openapi-ts.config.ts`, `openapi.json` export or `scripts/export_openapi.py`.
  - Rule (constitution v1.1.0, spec FR-023): any back-end API change updates `src/client` in the
    same change; pages call the back end only through it.
  - FastAPI routes keep explicit `operation_id`s (`listCases`, `getCaseSummary`, `getCaseFacets`,
    `getCase`, `submitDecision`, `getMe`, `getHealth`, `getSecretStatus`), matching the client
    function names.
  - The axios base URL is `''` (same origin), 10 s timeout (`src/lib/api.ts`). Errors are normalised
    in one place.
- **Rationale**: fewer tools in the chain; the frontend builds without Python. Drift is caught by
  `tsc`, the Vitest tests (fake back end mirrors the API) and P3–P5 against the real API.
- **Alternatives**: keep `@hey-api/openapi-ts` (removed by the 2026-12-01 decision);
  `openapi-typescript` + `openapi-fetch` (another generator, same objection).

## R6. Mock data source behind an adapter (AD-21)

- **Decision**:
  - A `CaseSource` protocol in `src/backend/app/cases/source.py` with `list`, `summary`, `facets`
    and `get`.
  - `MockCaseSource` builds 500 cases once at start-up with `random.Random(20261130)` (fixed seed,
    Principle II). Fictitious values only: plants `PLT-0x`, vendors "Northwind Botanicals"-style
    made-up names, materials `SKU-xxxxx`.
  - Results: 3–8 per case from a fixed characteristic list (pH, Viscosity, Specific gravity,
    Colour, Odour, Microbial count), with limits and pass/fail derived from the value.
  - Status distribution covers all 7 statuses and 3 buckets.
  - `case_id` = UUIDv5 of the inspection lot, so it is stable across restarts and works as a deep link.
  - Filter and sort happen in memory over 500 rows (microseconds).
  - The FastAPI dependency `get_case_source()` returns the singleton. Tests override it.
- **Rationale**: FR-021/022. POC 2 replaces `MockCaseSource` with a Lakebase-backed source with
  the same interface, and the pages don't change.
- **Alternatives**: a static JSON fixture file (not seeded or reproducible by script; harder to
  vary); SQLite (a database is out of scope).

## R7. Decision mock (FR-015–017, AD-23)

- **Decision**: `POST /api/cases/{case_id}/decision` with body
  `{decision: approve|reject|sqa_review, reason?: str, version: int}`.
  - The server re-validates with Pydantic (a `model_validator` requires a reason of 10–1,000
    characters for reject and sqa_review) → `422`.
  - Unknown case → `404`.
  - `version != current` → `409 {detail: "Case has changed; refresh to continue", current_version}`.
  - Otherwise `202` with `DecisionAck {case_id, inspection_lot, decision, received_at_utc,
    preview: true}`. **Nothing is stored and the state is unchanged.**
  - The frontend Zod schema mirrors the same rules (`superRefine`) so errors show before submit.
  - The submit button is disabled while the mutation is pending (double submit).
  - To demo the conflict path, the detail page has no hidden switch. Tests and the verify script
    send a stale `version` directly.
- **Rationale**: Shows the validation pattern on both client and server, plus the optimistic-lock
  conflict UX, with no persistence.

## R8. Theme and design tokens

- **Decision**:
  - shadcn/ui with Tailwind v4 CSS variables (`@theme inline` in `src/index.css`, `.dark` class
    variant).
  - Neutral base colour "slate" plus one primary colour token (`--primary`) that is easy to swap
    for ELC branding later.
  - The Zustand theme sets `document.documentElement.classList.toggle('dark', …)`. `system`
    follows `matchMedia('(prefers-color-scheme: dark)')` with a change listener.
  - A tiny inline script in `index.html` applies the stored theme before React mounts, so there
    is no light flash on dark reloads (SC-006).
  - The worklist table uses the same shadcn tokens, so it follows the theme with no extra code (R4).
- **Components** (added with `npx shadcn add`): button, card, badge, input, select, textarea,
  radio-group, label, form, dropdown-menu, avatar, breadcrumb, separator, skeleton, sonner
  (toasts), tooltip, sheet (collapsed nav on narrow windows), table (results table).
- **Rationale**: The matrix names shadcn/ui. Copied components are accessible (Radix) and
  themeable, which helps SC-003.

## R9. Shell layout

- **Decision**:
  - A CSS grid layout: a sidebar (240 px, collapsible to a 64 px icon rail, state in Zustand) and
    a main column with the top bar and `<Outlet/>`.
  - The top bar has breadcrumbs, a theme toggle (light, dark, system) and a user menu (avatar
    initials, name, email, groups, POC 1 secret status line).
  - The identity states for `/api/me` 401 and failure follow the spec edge cases.
  - Landmarks: `<nav aria-label="Main">`, `<header>`, `<main id="content">`, plus a skip link.
    Focus moves to `<main>` on route change (a11y).
- **Rationale**: FR-001–005, NFR-001 (drill-down navigation), SC-003.

## R10. Testing and measurement

- **Decision** (re-planned 2026-12-01):
  - **Backend**: pytest for the cases API (paging edges, every filter, sort both ways, summary
    equals list totals, facets, detail 404, decision 202/404/409/422) and the source adapter.
    Coverage gate stays ≥80%.
  - **Frontend unit/component**: Vitest + Testing Library against the in-house fake back end
    `src/test/mockHttp.ts` (replaces MSW). It installs an axios adapter on the typed client and
    offers the same small API the tests use (`http.get/post`, `HttpResponse.json`, `delay`,
    `server.use/resetHandlers`), with 10 ms simulated latency and an error on unhandled requests.
    Covered: shell (nav, theme persist, 404, error), worklist (URL ↔ query params, sort cycle,
    paging, empty state, row click and Enter), decision form (all validation paths, 409 message,
    double submit), Home (cards and the link to the filtered worklist), and the theme store.
  - **Walkthrough (FR-028)**: manual on the deployed app: Home → status card → worklist (page,
    sort, filter) → row → detail → invalid submit → valid submit → confirmation. One screenshot
    per step, light and dark, in `evidence/screens/`, plus `evidence/walkthrough-<UTC>.md` (steps,
    result, any visible wait > 1 s). Automated browser e2e (Playwright) was removed on 2026-12-01.
  - **Timing (SC-002)**: P6 in `verify_poc12.py`: ≥ 20 list requests with varied page/sort/filter
    against the deployed app, p95 < 1000 ms. This is now the primary SC-002 measure; the walkthrough
    adds the on-screen check. In-browser timing (`worklist-timing-*.json`) is no longer produced.
  - **Accessibility**: `scripts/a11y_poc12.sh` runs `lighthouse --only-categories=accessibility`
    on the 3 pages in light and dark mode. Browser resolution (analyze U1): `CHROME_PATH`, else a
    system Chrome/Chromium, else the Chromium already cached in `~/.cache/ms-playwright/` (no npm
    package needed); `~/.local/pw-libs` is added to `LD_LIBRARY_PATH` when present. In WSL the
    cached Chromium needs `libnss3`, `libnspr4` and `libasound2t64` (quickstart §1; F12-06). The bearer header goes
    through `--extra-headers` from an env var. Writes `evidence/a11y-<UTC>.json`. **VERIFY** headless
    Chrome in WSL. Fallback: the local production build (the UI code is identical).
- **Rationale**: Principle VI (constitution v1.1.0: Vitest + Testing Library only) and
  SC-002/003/007 as amended on 2026-12-01.

## R11. Scripted verification (Principle VI)

- **Decision**: `scripts/verify_poc12.py` reuses `verify_poc1` helpers (`Context`,
  `CheckResult`, `EvidenceRecord`, `write_evidence`) and adds checks P1–P7
  (`contracts/verify-cli.md`):
  - P1 runs the POC 1 checks V1–V8 (SC-008);
  - P2–P6 check deep links, data consistency, paging, the decision mock and API timing (SC-002);
  - P7 reads the newest accessibility evidence (`a11y-*.json`) and checks its threshold.
  - Re-plan 2026-12-01: the browser-timing (P7a) and e2e (P7c) sub-checks are retired, since no tool
    produces their files any more; the script no longer reads or reports them (T040). SC-002 is
    judged by P6 and SC-007 by the walkthrough record.
- **Rationale**: One command decides PASS/FAIL/PARTIAL, as in POC 1.

## R12. Deployment and cost

- **Decision**: No bundle changes. The same app, the same `source_code_path` (`src/backend`) and
  static build output. `scripts/build.sh` runs `npm ci` + `npm run build` (no client generation).
  Deploy with `scripts/deploy.sh` and stop with `scripts/teardown.sh stop` after every session.
  Lighthouse is dev-only and never shipped (`src/frontend` is not in the app source path).
- **Rationale**: FR-025, Principle III/IV. **VERIFY**: the static bundle stays well under the
  Apps source size limits. The bundle size is recorded in evidence.
