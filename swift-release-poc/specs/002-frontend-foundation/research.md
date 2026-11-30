# Research: POC 12 – Frontend Foundation

**Feature**: `002-frontend-foundation` | **Date**: 2026-11-30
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
  | `ag-grid-community` + `ag-grid-react` | 36.x | Worklist grid (Community only) |
  | `react-hook-form` + `@hookform/resolvers` + `zod` | 7.x / 7.x / 4.x | Decision form + schemas |
  | `axios` | 1.x | HTTP client used by the generated client |
  | `@hey-api/openapi-ts` (dev) | 0.99 | Generate the typed client + TanStack Query options from OpenAPI |
  | shadcn/ui (`shadcn` CLI 4.x, dev-time only) + `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge` | — | Accessible components copied into the repo |
  | `lucide-react` | latest | Icons |
  | `date-fns` | 4.x | UTC → local formatting (AD-24) |
  | `msw` (dev) | 3.x | Simulated back end in tests |
  | `@playwright/test` (dev) | 1.6x | End-to-end smoke test + timing |
  | `lighthouse` (dev) | 13.x | Accessibility score (SC-003) |

- **Rationale**: Upgrading Vite and Vitest to the latest majors (8 / 5) is unrelated to the POC
  hypothesis (Principle VII). The router plugin supports Vite 6. **VERIFY**: `npm install`
  resolves without peer conflicts, and `npm audit` shows no high or critical issues (as in POC 1).
- **Alternatives**: React Router (rejected: the matrix chose TanStack Router for type-safe search
  params); Redux Toolkit (too heavy for UI preferences only).

## R2. State model: three places, each with one job

- **Decision**:
  - **Server state** → TanStack Query: cases, summary, facets, case detail, identity. Query
    options come from the generated client (R5). `placeholderData: keepPreviousData` on the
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
- **Rationale**: Type-safe links and search params; code splitting keeps AG Grid (~1 MB) out of
  the Home bundle. Deep links already work on the server: POC 1's FastAPI catch-all returns
  `index.html` for any non-`/api` path (POC 1 research R7).
- **VERIFY**: the deployed app serves `/worklist?status=Posted` and `/cases/<id>` directly (V-check
  P2 in `contracts/verify-cli.md`).
- **Alternatives**: code-based route tree (more boilerplate, no automatic splitting).

## R4. Worklist grid: AG Grid Community as a *controlled* grid over one server page

- **Decision**: AG Grid renders only the current page's rows (`rowData` = one API page, default
  50 rows, options 25/50/100). Paging, sort and filter live outside the grid:
  - **Sorting**: header clicks are intercepted (`onSortChanged`) and update the URL. Columns use a
    no-op comparator, so the grid never re-sorts locally. The sort indicator is driven from the
    URL (`initialState` / column state applied on change).
  - **Filters**: a filter bar of shadcn `Select` controls (status, bucket, plant, vendor) and a
    debounced (300 ms) search input above the grid, not the grid's floating filters.
  - **Paging**: our own pager (first, previous, page x of y, next, last, page size), not the
    grid's built-in pagination.
  - **Row click** → `navigate({ to: '/cases/$caseId' })`.
  - Theming via the Theming API (`themeQuartz`). Dark mode switches `colorSchemeDark` from the
    Zustand theme. Modules registered: `ClientSideRowModelModule` plus the minimal set (tree-shaken).
- **Rationale**: AG Grid's server-side row model is Enterprise-only (licence decision open, see
  the frontend matrix caveat). The Community infinite row model fetches blocks in its own way and
  is hard to keep in sync with URL state. A controlled grid over one page is simple, uses only
  Community features, and makes every page change one request (FR-008).
- **Rapid typing (edge case)**: query keys include all params. TanStack Query discards out-of-date
  results and shows only the latest key; the debounce limits requests.
- **Alternatives**: TanStack Table (not the chosen grid: AD-04 names AG Grid); Infinite row model
  (rejected above).

## R5. API contract and generated client

- **Decision**:
  - FastAPI is the source of truth. A script `scripts/export_openapi.py` writes
    `src/frontend/openapi.json` from `create_app().openapi()` without starting a server.
  - `@hey-api/openapi-ts` config (`openapi-ts.config.ts`) uses plugins `@hey-api/client-axios`,
    `@hey-api/typescript`, `@hey-api/sdk` and `@tanstack/react-query`. Output goes to
    `src/frontend/src/client/` and is **committed**.
  - `npm run gen:api` = export + generate. `scripts/build.sh` runs it before the build, so a
    drifted client fails `tsc`.
  - FastAPI routes set explicit `operation_id`s (`listCases`, `getCaseSummary`, `getCaseFacets`,
    `getCase`, `submitDecision`, `getMe`, `getHealth`, `getSecretStatus`), so generated names are
    stable.
  - The axios base URL is `''` (same origin). Errors are normalised in one interceptor.
- **Rationale**: FR-023 (no hand-written types). Committing the output keeps reviews readable and
  lets the frontend build without Python. Regenerating in the build catches drift.
- **Alternatives**: `openapi-typescript` + `openapi-fetch` (rejected: the matrix names axios and
  hey-api); generating at runtime (impossible offline).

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
  - The AG Grid theme follows the same flag (R4).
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

- **Decision**:
  - **Backend**: pytest for the cases API (paging edges, every filter, sort both ways, summary
    equals list totals, facets, detail 404, decision 202/404/409/422) and the source adapter.
    Coverage gate stays ≥80%.
  - **Frontend unit/component**: Vitest + Testing Library + **msw** handlers built from the
    generated types: shell (nav, theme persist, 404, error), worklist (URL ↔ query params, empty
    state, row click), decision form (all validation paths, 409 message, double submit), Home
    (cards and the link to the filtered worklist), and the theme store (blocked storage).
  - **E2E**: Playwright (Chromium) `e2e/smoke.spec.ts`: Home → status card → worklist (page,
    sort, filter) → row → detail → invalid submit → valid submit → confirmation.
    `e2e/timing.spec.ts` runs 20 worklist changes and records action-to-rows-rendered times to
    `evidence/worklist-timing-<UTC>.json` (SC-002).
    - Against the **deployed** app, the Playwright context sends `Authorization: Bearer <token>`
      from `databricks auth token -p swift-poc` (POC 1 finding F-04). The token comes from an env
      var and is never written to disk or evidence. **VERIFY** that the app proxy accepts bearer
      tokens for page (HTML) requests, not just `/api`.
    - **Fallback**: run against the local production build served by uvicorn with
      `X-Forwarded-*` headers injected by Playwright, and record PARTIAL for the deployed walkthrough.
  - **Accessibility**: `scripts/a11y_poc12.sh` runs `lighthouse --only-categories=accessibility`
    on the 3 pages in light and dark mode (dark via a pre-seeded storage value). It uses
    Playwright's Chromium (`CHROME_PATH`) and the same bearer header (`--extra-headers`), and
    writes `evidence/a11y-<UTC>.json` with the scores. **VERIFY** headless Chrome in WSL.
    Fallback: the local production build (the UI code is identical).
- **Rationale**: Principle VI and SC-002/003/007. Timing in the browser measures what the spec
  measures (user action to rows shown); the verify script adds an API round-trip timing as
  supporting evidence.

## R11. Scripted verification (Principle VI)

- **Decision**: `scripts/verify_poc12.py` reuses `verify_poc1` helpers (`Context`,
  `CheckResult`, `EvidenceRecord`, `write_evidence`) and adds checks P1–P7
  (`contracts/verify-cli.md`):
  - P1 runs the POC 1 checks V1–V8 (SC-008);
  - P2–P7 check deep links, data consistency, the decision mock and API timing.
  - Browser timing and accessibility come from R10's evidence files. The script reads the newest
    ones and checks their thresholds, so one script gives the overall outcome.
- **Rationale**: One command decides PASS/FAIL/PARTIAL, as in POC 1.

## R12. Deployment and cost

- **Decision**: No bundle changes. The same app, the same `source_code_path` (`src/backend`) and
  static build output. `scripts/build.sh` gains `npm run gen:api`. Deploy with
  `scripts/deploy.sh` and stop with `scripts/teardown.sh stop` after every session.
  Playwright/Lighthouse binaries are dev-only and never shipped (`src/frontend` is not in the app
  source path).
- **Rationale**: FR-025, Principle III/IV. **VERIFY**: the static bundle stays well under the
  Apps source size limits. The bundle size is recorded in evidence.
