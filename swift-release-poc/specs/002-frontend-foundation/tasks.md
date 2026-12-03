---

description: "Task list for POC 12 – Frontend Foundation"
---

# Tasks: POC 12 – Frontend Foundation

**Input**: Design documents from `/specs/002-frontend-foundation/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (openapi-cases.yaml,
ui-routes.md, verify-cli.md), quickstart.md

**Regenerated 2026-12-01** for the stack decision (spec amendment, plan re-plan, constitution
v1.1.0): AG Grid → TanStack Table v9; Playwright, MSW and `@hey-api/openapi-ts` removed; the API
client is hand-maintained. Task IDs are kept stable: completed tasks keep their status and were
reworded to match the code as it is now; T039, T040, T042 and T044 are new open tasks in the
slots of removed Playwright work.

**Tests**: REQUESTED by the spec (FR-027 front-end tests with a simulated back end, FR-028 manual
walkthrough, FR-029 backend ≥ 80%, FR-030 accessibility audit) and the constitution (Principle VI).
Test tasks come before their implementation tasks in each phase.

**Organization**: Tasks are grouped by user story. The whole mock cases API (backend + typed
client) is **Foundational**, because every page depends on it. US5 (deploy and verify, P2) runs
**last** because it validates all pages on the deployed app.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 shell · US2 worklist · US3 case detail · US4 Home · US5 deploy & verify
- Paths are relative to `swift-release-poc/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, tooling and configuration (research R1, R3, R5, R8, R10)

- [X] T001 Add front-end dependencies to `src/frontend/package.json` per research R1, keeping the
  existing Vite 6 / Vitest 4 / TS ~5.8 majors:
  - runtime: `@tanstack/react-router`, `@tanstack/react-table` (v9), `zustand`, `react-hook-form`, `@hookform/resolvers`, `zod`, `axios`, `lucide-react`, `date-fns`, `date-fns-tz`, `echarts`, `echarts-for-react`, `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`;
  - dev: `@tanstack/router-plugin`, `lighthouse`, `@types/node`, Vitest + Testing Library + jsdom.

  Run `npm install`. `npm audit` must report no high or critical issues; record any accepted
  moderate issues in the task notes.
  - *Done*: `npm audit --omit=dev` = 0. Full audit: 11 high / 23 moderate, all in the dev-only
    `lighthouse` tree (puppeteer-core, basic-ftp, extract-zip…), never shipped (F12-01).
  - *2026-12-01*: `ag-grid-community`, `ag-grid-react`, `@hey-api/openapi-ts`, `msw` and
    `@playwright/test` uninstalled; `@tanstack/react-table` 9 installed. `@tanstack/react-virtual`
    deferred (research R4).
- [X] T002 Configure the `@` path alias (`src/*`) in `src/frontend/tsconfig.json` and
  `src/frontend/vite.config.ts`. Add `@tanstack/router-plugin/vite`
  (`target: 'react'`, `autoCodeSplitting: true`, routes dir `src/routes`) **before**
  `@vitejs/plugin-react` in `src/frontend/vite.config.ts`. Keep the outDir `../backend/static`,
  the `/api` proxy and the jsdom test env.
- [X] T003 Initialise shadcn/ui (Tailwind v4, base colour slate) creating `src/frontend/components.json`
  and `src/frontend/src/lib/utils.ts`. Add these components into `src/frontend/src/components/ui/`:
  button, card, badge, input, select, textarea, radio-group, label, form, dropdown-menu, avatar,
  breadcrumb, separator, skeleton, sonner, tooltip, sheet, table (research R8).
  - *Done, with deviations*: `sonner` removed (outcomes are inline status/alert per ui-routes.md);
    filters/page size use a styled native `<select>` (`ui/native-select.tsx`) instead of the Radix
    Select — real combobox semantics, no portal, simpler tests (F12-03).
- [X] T004 [P] Keep only the `dev`, `build`, `test` (vitest) and `preview` npm scripts in
  `src/frontend/package.json`. *2026-12-01*: removed the `gen:api` and `e2e` scripts, deleted
  `src/frontend/playwright.config.ts` and the `src/frontend/e2e/` folder, dropped them from the
  `include` list in `src/frontend/tsconfig.json`, and removed the `e2e/**` exclude in
  `src/frontend/vite.config.ts` (research R10).
- [X] T005 [P] Create `specs/002-frontend-foundation/evidence/.gitkeep` and
  `specs/002-frontend-foundation/evidence/findings.md` (header only). Add `src/frontend/test-results/`
  and `.lighthouseci/` to `.gitignore` (*2026-12-01*: `playwright-report/` entry removed).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Mock cases API behind the adapter, the typed client, API/test plumbing, shared
formatting. All pages depend on this.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Tests (write first, must fail)

- [X] T006 [P] Write `src/backend/tests/test_case_source.py`:
  - two `MockCaseSource()` builds are identical (seed);
  - exactly 500 cases;
  - distribution rules from data-model.md `ReleaseCase` (every status ≥ 20, bucket ≥ 50, plant ≥ 40; `bucket = sqa_review` iff `status = sqa_review`);
  - `ReleaseCase.case_id` = UUIDv5 of `ReleaseCase.inspection_lot`;
  - `ReleaseCase.updated_at` ≥ `ReleaseCase.created_at`, both UTC;
  - 3–8 `CaseDetail.results` per case;
  - `InspectionResult.passed` matches the limits (open bounds ignored);
  - `posting_failed` / `rejected` cases have ≥ 1 failed result.
- [X] T007 [P] Write `src/backend/tests/test_cases_api.py` against contracts/openapi-cases.yaml:
  - **listCases paging**: `CasePage.page_size` default 50 and ∈ {25, 50, 100} (else 422); `CasePage.page` clamps past the end; `CasePage.total` after filters.
  - **listCases sort and filters**: sort asc/desc on every `CaseQuery.sort` value; each filter `CaseQuery.status`, `.bucket`, `.plant`, `.vendor`, `.q` (case-insensitive over lot/material/PO; length rule → 422).
  - **getCaseSummary**: `CaseSummary.by_status` has all 7 statuses in state-machine order, sum = `CaseSummary.total` = 500, and each count = `listCases(status).total`.
  - **getCaseFacets**: sorted, distinct `CaseFacets` lists.
  - **getCase**: 200, 404 (`ErrorResponse`), 422 (bad UUID).
  - **submitDecision**: 202 `DecisionAck.preview == true`; 404; 409 `VersionConflict.current_version`; 422 for a missing `DecisionRequest.decision`, for reject/sqa_review with an empty or < 10-char `DecisionRequest.reason`, and for a reason > 1,000.
  - **No state change**: a GET after the decision shows the same `ReleaseCase.status` and `.version`.
  - **OpenAPI**: the document contains the operationIds `listCases`, `getCaseSummary`, `getCaseFacets`, `getCase`, `submitDecision`, `getHealth`, `getMe`, `getSecretStatus`.
  - **Override**: the source can be replaced through the `get_case_source` dependency.

### Implementation

- [X] T008 Create `src/backend/app/cases/__init__.py` and `src/backend/app/cases/models.py` with
  Pydantic v2 models:
  - Enums: data-model.md `CaseStatus`, `Bucket`, `Decision`, `SortField`, `SortOrder`.
  - Entities:
    - `ReleaseCase` (all fields per data-model.md `ReleaseCase.*`);
    - `InspectionResult` (data-model.md `InspectionResult.*`);
    - `CaseDetail` (`CaseDetail.results`);
    - `CasePage` (data-model.md `CasePage.items`, `.total`, `.page`, `.page_size`);
    - `CaseSummary` (`CaseSummary.total`, `.by_status`);
    - `CaseFacets` (`CaseFacets.plants`, `.vendors`, `.statuses`, `.buckets`).
  - Decision types:
    - `DecisionRequest` with a `model_validator` for data-model.md `DecisionRequest.reason` rules, plus `DecisionRequest.decision` and `.version`;
    - `DecisionAck` with `DecisionAck.preview` as `Literal[True]`;
    - `VersionConflict` (`VersionConflict.detail`, `.current_version`).
- [X] T009 Implement `src/backend/app/cases/source.py`:
  - a `CaseSource` Protocol (`list(query)`, `summary()`, `facets()`, `get(case_id)`);
  - `MockCaseSource` (seed `20261130`, reference date 2026-11-30, fictitious names; distribution and result rules per data-model.md `ReleaseCase`, `InspectionResult.passed`; in-memory filter, sort and paging honouring data-model.md `CaseQuery.*` and `CasePage.page` clamping);
  - a cached singleton `get_case_source()`.

  Makes T006 pass (research R6).
- [X] T010 Implement `src/backend/app/cases/router.py` (`APIRouter(prefix="/cases")`) with the 5
  endpoints and operationIds from contracts/openapi-cases.yaml, using `Depends(get_case_source)`.
  Decision handling follows research R7 (409 body = data-model.md `VersionConflict`; nothing stored).
  In `src/backend/app/main.py`:
  - include the cases router inside `build_api_router()` **before** the `/{rest:path}` JSON-404 catch-all;
  - add `operation_id`s `getHealth`, `getMe`, `getSecretStatus` to the POC 1 routes.

  Makes T007 pass. Backend coverage stays ≥ 80%.
- [X] T011 Commit the typed API client in `src/frontend/src/client/` (types, sdk functions, axios
  client, TanStack Query options) for the operationIds in contracts/openapi-cases.yaml; it is
  maintained by hand from now on (research R5, spec FR-023). *2026-12-01*: deleted
  `scripts/export_openapi.py`, `src/frontend/openapi-ts.config.ts` and `src/frontend/openapi.json`,
  and removed `npm run gen:api` from `scripts/build.sh` (now `npm ci && npm run build`).
- [X] T012 Create `src/frontend/src/lib/api.ts`, which configures the typed client's axios instance
  (`baseURL: ''`, 10 s timeout, and an interceptor normalising errors to `{status, detail}`).
  Rewrite `src/frontend/src/main.tsx` to create the `QueryClient` (retry 1, `staleTime` 30 s) and
  the router (`routeTree.gen.ts`, `context: {queryClient}`, `defaultPendingMs: 300`,
  `defaultPreload: 'intent'`). Render `RouterProvider` inside `QueryClientProvider` (research R2/R3).
- [X] T013 [P] Create the test infrastructure:
  - `src/frontend/src/test/mockHttp.ts`: the in-house fake back end (replaces MSW, 2026-12-01). It installs an axios adapter on the typed client and offers `http.get/post`, `HttpResponse.json`, `delay` and `setupServer()` with `listen/use/resetHandlers/close`; 10 ms simulated latency; unhandled requests error (research R10);
  - `src/frontend/src/test/fixtures.ts`: a small typed fixture set built from the client types (60 cases across all statuses, 2 details);
  - `src/frontend/src/test/handlers.ts`: handlers for all 8 operations, including list paging/sort/filter over the fixtures, 404/409/422 paths and a 401 `/api/me` variant, plus a `requests` log;
  - `src/frontend/src/test/server.ts`;
  - `src/frontend/src/test/render.tsx`: `renderRoute(path)` with a memory-history router and a fresh QueryClient.

  Start and reset the fake server in `src/frontend/src/setupTests.ts`.
- [X] T014 [P] Create `src/frontend/src/lib/labels.ts` (display labels and state-machine order for
  data-model.md `CaseStatus`, `Bucket`, `Decision`) and `src/frontend/src/lib/format.ts`. `format.ts`
  holds the date-fns helpers that format UTC ISO strings in local time with a zone abbreviation
  (AD-24), with tests in `src/frontend/src/lib/format.test.ts`.

**Checkpoint**: `uv run pytest` (backend) is green at ≥ 80%; `npx tsc -b` passes.

---

## Phase 3: User Story 1 - Navigate the app through a consistent shell (Priority: P1) 🎯 MVP

**Goal**: The shared shell (side nav, top bar with the forwarded user, breadcrumbs, persisted theme
and collapse, not-found/error/loading) around placeholder pages.

**Independent Test**: Open the app (local build or deployed). Check the nav, the signed-in name,
the breadcrumbs, dark mode surviving a reload, the collapse surviving a reload, `/nope` → Page not
found, and the error page when `/api/me` fails (spec US1).

### Tests for User Story 1

- [X] T015 [P] [US1] Write `src/frontend/src/store/ui.test.ts`:
  - data-model.md `UiPreferences.theme` / `UiPreferences.sidebarCollapsed` defaults (`system`, `false`), persisted under key `swift-ui`;
  - when `localStorage` throws, it falls back to memory with no error;
  - `useResolvedTheme()` follows `prefers-color-scheme` and its change event when the theme is `system`.
- [X] T016 [P] [US1] Write `src/frontend/src/components/shell/AppShell.test.tsx` per
  contracts/ui-routes.md "Shell elements":
  - the "Main" nav links and `aria-current`;
  - breadcrumbs per route;
  - collapse button names and persistence;
  - the Theme menu toggles `html.dark`;
  - the user menu shows the name, email, groups and "Secret available: yes/no";
  - identity states: 401 → "Not signed in through the workspace", 500 → "Unknown user";
  - an unknown path → "Page not found" with "Go to Home";
  - a route error → `alert` + "Try again";
  - the skip link, and focus moving to `main` after navigation.

### Implementation for User Story 1

- [X] T017 [US1] Implement `src/frontend/src/store/ui.ts`:
  - a Zustand 5 store with `persist` (`createJSONStorage` over a safe `localStorage` wrapper) for data-model.md `UiPreferences.theme` and `UiPreferences.sidebarCollapsed`;
  - actions `setTheme` and `toggleSidebar`;
  - a `useResolvedTheme()` hook;
  - an effect hook applying `html.dark`.

  Makes T015 pass.
- [X] T018 [P] [US1] Define light/dark design tokens in `src/frontend/src/index.css` (shadcn
  Tailwind v4 `@theme inline`, `.dark` variant, slate neutral, a single `--primary` brand token with
  a comment for ELC branding). Add the inline pre-mount theme script to `src/frontend/index.html`,
  which reads `swift-ui` and handles the `system` theme (research R8, SC-006).
- [X] T019 [US1] Implement the shell components in `src/frontend/src/components/shell/`: `AppShell.tsx`,
  `SideNav.tsx` (lucide icons, 240/64 px collapse, `Sheet` on narrow windows), `TopBar.tsx`,
  `Breadcrumbs.tsx` (from `useMatches()` + `staticData.crumb`), `ThemeMenu.tsx`, `UserMenu.tsx`
  (`getMeOptions` + `getSecretStatusOptions` from `src/client`, identity states), `NotFound.tsx`,
  `RouteError.tsx` and `PendingFallback.tsx`. Accessible names follow contracts/ui-routes.md.
- [X] T020 [US1] Create the routes:
  - `src/frontend/src/routes/__root.tsx`: `createRootRouteWithContext<{queryClient}>`, the shell, `notFoundComponent`, `errorComponent`, `pendingComponent`, focus `main` on resolved navigation;
  - placeholder `src/frontend/src/routes/index.tsx`, `worklist.tsx` and `cases.$caseId.tsx`, each with `staticData.crumb`.

  Makes T016 pass.
- [X] T021 [US1] Delete the POC 1 page files `src/frontend/src/App.tsx`, `src/frontend/src/api.ts`
  and `src/frontend/src/App.test.tsx`. Their behaviours are covered by T016 (identity, groups,
  401, secret line). Confirm `npm test -- --run` and `npx tsc -b` pass.

**Checkpoint**: The shell works locally (`scripts/build.sh` + uvicorn); US1 acceptance scenarios 1–6 pass manually.

---

## Phase 4: User Story 2 - Find release cases in a large worklist (Priority: P1)

**Goal**: A server-paged, sortable, filterable worklist whose view lives in the URL; a row click
opens the case.

**Independent Test**: Page, sort and filter; copy the URL into a new tab and get the same view; an
empty state appears for no matches; a row click goes to `/cases/<id>` and Back restores the view
(spec US2).

### Tests for User Story 2

- [X] T022 [P] [US2] Write `src/frontend/src/lib/worklistSearch.test.ts` for the search schema:
  - defaults and `.catch()` fallbacks for every data-model.md `CaseQuery.page`, `CaseQuery.page_size`, `CaseQuery.sort`, `CaseQuery.order`, `CaseQuery.status`, `CaseQuery.bucket`, `CaseQuery.plant`, `CaseQuery.vendor`, `CaseQuery.q`;
  - `?page=abc&status=bogus` → defaults;
  - serialisation to API params.
- [X] T023 [P] [US2] Write `src/frontend/src/components/worklist/Worklist.test.tsx` per
  contracts/ui-routes.md "Worklist":
  - the URL drives the request params (the fake back end's `requests` log records them);
  - a header click cycles the sort and updates the URL;
  - a filter change resets the page to 1;
  - the search box debounces 300 ms;
  - pager buttons and disabled states;
  - the "`<n>` cases" text;
  - the empty state + "Clear filters";
  - a row click / Enter navigates to `/cases/$caseId` (rows found by `data-row-index`, cells by `gridcell`);
  - `data-testid="worklist-rows-ready"` with `data-query-key` after rows render;
  - an invalid URL is rewritten to defaults.

### Implementation for User Story 2

- [X] T024 [US2] Implement `src/frontend/src/lib/worklistSearch.ts`: a Zod 4 schema for data-model.md
  `CaseQuery.*` with `.catch()` defaults, plus `toApiQuery()`. Makes T022 pass.
- [X] T025 [P] [US2] Implement `src/frontend/src/components/worklist/FilterBar.tsx`: shadcn Selects
  "Status", "Bucket", "Plant", "Vendor" fed by `getCaseFacetsOptions`, each with "All"; a debounced
  searchbox "Search lot, material or PO" limited to 50 characters (data-model.md `CaseQuery.q`); and
  a "Clear filters" button.
- [X] T026 [P] [US2] Implement `src/frontend/src/components/worklist/CasesGrid.tsx` with TanStack
  Table v9 (research R4, contracts/ui-routes.md "Worklist"):
  - `useTable` with `tableFeatures({ rowSortingFeature })`, `manualSorting`, `sortDescFirst: false`, `getRowId` = `case_id`;
  - markup from the shadcn `Table` components: `role="grid"`, header buttons with `aria-sort`, rows with `data-row-index` and `tabIndex=0`, cells `role="gridcell"`;
  - columns per contracts/ui-routes.md, with a status `Badge` cell and created time via `lib/format.ts`; long vendors truncated with `title`;
  - sort state from the URL; `onSortingChange` → navigate (asc → desc → none); row click / Enter → `/cases/$caseId`;
  - the rows-ready hook (`data-query-key` set after rows render).

  *2026-12-01*: replaced the AG Grid Community implementation; all 70 Vitest tests pass.
- [X] T027 [P] [US2] Implement `src/frontend/src/components/worklist/Pager.tsx`: First, Previous,
  "Page n of m", Next, Last, and "Rows per page" (25/50/100 per data-model.md `CaseQuery.page_size`).
- [X] T028 [US2] Implement `src/frontend/src/routes/worklist.tsx`:
  - `validateSearch` with the T024 schema; `loaderDeps` and a loader with `ensureQueryData(listCasesOptions)`;
  - `useQuery` with `placeholderData: keepPreviousData`;
  - the "Release worklist" heading and count; the empty state;
  - FilterBar + CasesGrid + Pager wiring; filter changes reset `page`.

  Makes T023 pass.

**Checkpoint**: US1 + US2 work locally; deep links to filtered worklists work.

---

## Phase 5: User Story 3 - Review a case and record a decision (Priority: P2)

**Goal**: A case header, results table and validated decision form posting to the mock (202 / 409 / 422 / 404).

**Independent Test**: Open `/cases/<id>` directly. Empty submit → error; Reject with a short reason
→ error; valid Approve → preview confirmation; a stale version → refresh prompt; an unknown id →
Case not found; the case is unchanged after a reload (spec US3).

### Tests for User Story 3

- [X] T029 [P] [US3] Write `src/frontend/src/lib/decisionSchema.test.ts` for the Zod decision
  schema: data-model.md `DecisionRequest.decision` required; `DecisionRequest.reason` rules for
  reject and sqa_review (trimmed, 10–1,000) and ≤ 1,000 for approve; `DecisionRequest.version`
  carried through.
- [X] T030 [P] [US3] Write `src/frontend/src/components/case/CaseDetail.test.tsx` per
  contracts/ui-routes.md "Case detail":
  - the header fields, including local time + zone and version;
  - the results table with "Pass"/"Fail" text;
  - empty submit → error next to Decision, and no request (fake back end `requests` log);
  - Reject with a short reason → error next to Reason;
  - the character counter;
  - valid Approve → `status` message with the preview wording;
  - 409 → `alert` + "Refresh case" refetches;
  - 422 → `alert`;
  - the button is disabled while pending;
  - 404 → "Case not found" + "Back to worklist".

### Implementation for User Story 3

- [X] T031 [US3] Implement `src/frontend/src/lib/decisionSchema.ts`: Zod 4 with `superRefine`
  mirroring data-model.md `DecisionRequest.reason` / `.decision` / `.version`. Makes T029 pass.
- [X] T032 [P] [US3] Implement `src/frontend/src/components/case/CaseHeader.tsx` (description list per
  data-model.md `ReleaseCase.*`, status badge) and `src/frontend/src/components/case/ResultsTable.tsx`
  (shadcn Table, limits shown "—" when null per data-model.md `InspectionResult.lower_limit` /
  `.upper_limit`, Pass/Fail icon + text per `InspectionResult.passed`).
- [X] T033 [US3] Implement `src/frontend/src/components/case/DecisionForm.tsx`: React Hook Form +
  `zodResolver(decisionSchema)` with:
  - a RadioGroup "Decision" and a Textarea "Reason" with a counter;
  - the "Preview only: decisions are not recorded." notice;
  - `submitDecisionMutation` from `src/client`, with submit disabled while pending;
  - outcome messages for 202 / 409 (Refresh case → invalidate `getCase`) / 422 / network errors;
  - the version is taken from the loaded case.
- [X] T034 [US3] Implement `src/frontend/src/routes/cases.$caseId.tsx`: a loader with
  `ensureQueryData(getCaseOptions)`, a dynamic crumb = inspection lot, a 404 → "Case not found" view,
  and the CaseHeader + ResultsTable + DecisionForm layout. Makes T030 pass.

**Checkpoint**: The worklist → detail → decision flow works locally.

---

## Phase 6: User Story 4 - See case counts on the Home page (Priority: P3)

**Goal**: Status cards with counts that link to the filtered worklist.

**Independent Test**: The card counts equal the worklist totals per status; a click opens
`/worklist?status=…` with the same count (spec US4, SC-010).

### Tests for User Story 4

- [X] T035 [P] [US4] Write `src/frontend/src/components/home/Home.test.tsx`:
  - 7 status cards in state-machine order (data-model.md `CaseSummary.by_status`), plus Total = `CaseSummary.total`;
  - link names "`<Label>`: `<n>` cases" with hrefs `/worklist?status=<status>`;
  - 7 skeletons while loading;
  - the error state uses RouteError.

### Implementation for User Story 4

- [X] T036 [US4] Implement `src/frontend/src/components/home/StatusCards.tsx` and
  `src/frontend/src/routes/index.tsx` (heading "Release overview", `ensureQueryData(getCaseSummaryOptions)`,
  shadcn Cards as router `Link`s, a Total card, skeletons, plus one ECharts bar chart of counts by status per the frontend matrix). Makes T035 pass.

**Checkpoint**: All pages work locally; `npm test -- --run` and `npx tsc -b` are green.

---

## Phase 7: User Story 5 - Deploy and verify with the existing process (Priority: P2)

**Goal**: The new frontend runs on `swift-hello` via the standard deploy; scripted verification,
Lighthouse and the manual walkthrough prove SC-001..SC-003, SC-007..SC-010.

**Independent Test**: `scripts/deploy.sh` from a clean checkout; the 3 deep links load; Lighthouse
and `verify_poc12.py` (incl. P6 timing) pass; the manual walkthrough is recorded; then
`scripts/teardown.sh stop` → T1/T2 PASS.

### Tests for User Story 5

- [X] T037 [P] [US5] Write `scripts/tests/test_verify_poc12.py` (fakes as in
  `test_verify_poc1.py`):
  - P2: HTML detection, and non-HTML → FAIL;
  - P3: the consistency maths;
  - P4: page clamp and sort reversal;
  - P5: the expected status codes and the unchanged state;
  - P6: p95 calculation and the threshold;
  - P7: newest-file selection, thresholds, and a missing file → SKIP → PARTIAL;
  - P1: delegation to the POC 1 checks, with V-results prefixed;
  - evidence written with no token or full email.

### Implementation for User Story 5

- [X] T038 [US5] Implement `scripts/verify_poc12.py` per contracts/verify-cli.md:
  - checks P1–P7, plus `--teardown-check` (T1/T2);
  - it imports `verify_poc1` for `Context`, the checks and the evidence writer;
  - evidence goes to `specs/002-frontend-foundation/evidence/`.

  Makes T037 pass.
- [X] T039 [P] [US5] Create the walkthrough record template
  `specs/002-frontend-foundation/evidence/walkthrough-TEMPLATE.md` (spec FR-028, research R10,
  contracts/verify-cli.md "Evidence producers"): a table with one row per step (Home → "Posted" card
  → worklist next page, sort by Material, filter Plant → first row → detail → empty submit error →
  Reject with a short reason error → valid Approve preview confirmation → deep links
  `/worklist?status=posted&page=2` and `/nope`), columns step, expected, result (pass/fail),
  visible wait > 1 s (y/n), screenshot file `screens/<step>-<theme>.png`; plus header fields for
  date (UTC), base URL host, browser and tester (display name only).
- [X] T040 [US5] Retire the browser sub-checks in `scripts/verify_poc12.py` per
  contracts/verify-cli.md: P7 checks only the newest `evidence/a11y-*.json` (P7b); remove the
  `worklist-timing-*` (P7a) and `e2e-*` (P7c) reads so their absence no longer yields SKIP or
  PARTIAL; label P6 as the SC-002 measure. Update `scripts/tests/test_verify_poc12.py` accordingly
  (drop the timing/e2e cases, keep a11y newest-file, threshold and missing-file → SKIP).
  `uv run pytest scripts/tests` stays green.
- [X] T041 [P] [US5] Write `scripts/a11y_poc12.sh`:
  - Lighthouse `--only-categories=accessibility` for `/`, `/worklist` and the first case, in light and dark (dark via Chrome `--force-dark-mode`, relying on the default `system` theme; analyze U1);
  - Chrome: `CHROME_PATH`, else a system Chrome/Chromium, else the newest cached `~/.cache/ms-playwright/chromium-*` (with `~/.local/pw-libs` added to `LD_LIBRARY_PATH` when present); exit 2 with a message if none (*2026-12-01*, analyze U1); the `--extra-headers` bearer from `DATABRICKS_BEARER` when set;
  - writes `specs/002-frontend-foundation/evidence/a11y-<UTC>.json` (`{page, theme, score}` × 6, no headers or tokens).
- [ ] T042 [US5] Local full run:
  - `scripts/build.sh`, then serve with uvicorn on 8000 (quickstart §4);
  - prerequisite (analyze U1): the browser check in quickstart §1 prints a version; if `libnss3`/`libasound2t64` are missing, run the sudo install there first;
  - run `scripts/a11y_poc12.sh` against `http://localhost:8000`;
  - walk the T039 steps once locally to catch issues;
  - fix any failures and any accessibility issues below 90 (the new TanStack table markup is the main change to re-audit).

  This is the sanity check before deploying.
- [X] T043 [US5] Deploy with `scripts/deploy.sh` and record `specs/002-frontend-foundation/evidence/deploy.txt`:
  the deploy duration, the static bundle size (`du -sh src/backend/static`, largest chunks), and the
  app status (masked emails).
- [ ] T044 [US5] Against the deployed app, with `DATABRICKS_BEARER` exported (quickstart §5):
  - redeploy with `scripts/deploy.sh` first (the T043 deploy predates the TanStack table) and update `specs/002-frontend-foundation/evidence/deploy.txt`;
  - run `scripts/a11y_poc12.sh`. **VERIFY** the app proxy accepts the bearer for HTML pages (research R10). If accepted: keep the deployed evidence. If rejected: keep the T042 local evidence, record the finding in `specs/002-frontend-foundation/evidence/findings.md`, and mark SC-003 as measured locally (PARTIAL);
  - do the manual walkthrough in the browser at the app URL and save `specs/002-frontend-foundation/evidence/walkthrough-<UTC>.md` (from the T039 template) and the screenshots in `specs/002-frontend-foundation/evidence/screens/` (user menu closed).
- [X] T045 [US5] Run `uv run scripts/verify_poc12.py --profile swift-poc` (after T040) and resolve
  failures until P1–P7 PASS (or the PARTIAL is documented); P6 is the SC-002 measure. Evidence goes to `specs/002-frontend-foundation/evidence/verify-<UTC>.json|md`.
  Done 2026-12-01: `verify-20261201T122342Z` P1–P6 PASS (P6 p95 230 ms), P7 SKIP → PARTIAL, documented as F12-08.
- [X] T046 [US5] Run `scripts/teardown.sh stop` and
  `uv run scripts/verify_poc12.py --teardown-check`. T1/T2 PASS (SC-009).
  Done 2026-12-01: `verify-20261201T122646Z-teardown` T1 PASS (compute STOPPED), T2 PASS (0 active runs).

**Checkpoint**: The deployed app is verified, evidence is recorded and compute is stopped.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T047 [P] Quality gates to `specs/002-frontend-foundation/evidence/coverage.txt`:
  - backend `uv run pytest` (≥ 80%) + ruff;
  - root `uv run pytest` + ruff;
  - `npm test -- --run`, `npx tsc -b`, `npm audit --audit-level=high`;
  - client drift check: compare the operationIds and schemas in `src/frontend/src/client/types.gen.ts` with the running backend's `/openapi.json` (no generator; spec FR-023) and note the result.
  Done 2026-12-01: all PASS (backend 99.72%, 78 + 69 + 70 tests, ruff, tsc, prod audit 0, client drift 0); full audit's 10 high are lighthouse-only, accepted per F12-01.
- [X] T048 [P] Leak/PII scan to `specs/002-frontend-foundation/evidence/leak-scan.txt`: reuse the POC 1
  T051 approach over committable files (tokens `dapi…`, `eyJ…`, the secret value, unmasked
  workspace emails) and the evidence JSON and screenshots folder listing. The result must be 0.
  Done 2026-12-01: 235 files, 0 secret/token/unmasked-email matches (PASS). `screens/` does not exist yet: **re-scan required after the T044 walkthrough** (screenshots: display name only, no tokens/full emails).
- [ ] T049 Manual checks to `specs/002-frontend-foundation/evidence/manual-checks.md`:
  - SC-004: a first-time user goes Home → case → valid decision in < 60 s (time it; ask a teammate if possible);
  - SC-006: dark theme over 5 reloads + a browser restart;
  - narrow window: the nav collapses to icons;
  - Chrome and Edge both load all 3 pages (NFR-001).
- [X] T050 [P] Update `DEPLOY.md` (Lighthouse command, manual walkthrough step, no client
  generation) and `specs/002-frontend-foundation/quickstart.md` with anything learned during T042–T046.
  Done 2026-12-01: DEPLOY.md gains §5b (Lighthouse + verify_poc12 + walkthrough), the no-client-generation note and the POC 12 teardown check; quickstart.md gains the T042–T046 lessons (Chromium symptom, no Windows Chrome from WSL, PARTIAL without a11y, ~8 min deploy, reference run, screenshot re-scan, teardown evidence paths, tracker waived).
- [ ] T051 Write `specs/002-frontend-foundation/evidence/OUTCOME.md`:
  - PASS/FAIL/PARTIAL per SC-001..SC-010 with evidence links;
  - findings;
  - a stack verdict per library (keep / replace);
  - the table-library conclusion: TanStack Table v9 replaced AG Grid on 2026-12-01 (no licence needed), with the AD-04 deviation and a request to the architecture owner to update AD-04 in `docs/source/SR_App_Architecture.xlsx`;
  - the AD-26/AD-31 deviation (manual walkthrough instead of automated browser e2e);
  - traceability to AD-04/20/21/23/24/26/31 and NFR-001/024;
  - the fallback if anything failed.
  Draft 2026-12-01: `evidence/OUTCOME.md` written (PARTIAL, automated PASS); SC-003/004/006 and the walkthrough parts of SC-002/SC-007 pending. Finalize and mark [X] after T042/T044/T049.
- [X] T052 ~~Add the POC 12 row to `docs/source/App POC tracker.xlsx`~~ Waived by the user on
  2026-11-30 (plan Complexity Tracking); OUTCOME.md is the record.
- [ ] T053 Final teardown: `scripts/teardown.sh stop` and confirm `--teardown-check` PASS
  (keep `swift-hello` for later POCs).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → no dependencies. T002/T003 edit config used by everything; T004/T005 are parallel.
- **Foundational (Phase 2)** → depends on Setup. Backend T006–T010 → client T011 → T012. T013 needs
  the client types (after T011). T014 is independent. **Blocks all stories.**
- **US1 (Phase 3)** → depends on Foundational. Provides the root route/shell that US2–US4 render inside.
- **US2 (Phase 4)** → depends on US1 (`worklist.tsx` placeholder, shell).
- **US3 (Phase 5)** → depends on US1. It is independent of US2 (testable by direct URL); the row
  click from US2 is only needed for the walkthrough.
- **US4 (Phase 6)** → depends on US1. Its link targets the US2 worklist (works as a URL even before US2).
- **US5 (Phase 7)** → depends on US1–US4 (the walkthrough covers all pages; P3 needs the summary).
- **Polish (Phase 8)** → after US5.

### Story completion order

```text
Setup ─> Foundational ─> US1 ─┬─> US2 ─┐
                              ├─> US3 ─┼─> US5 ─> Polish
                              └─> US4 ─┘
```

### Within each story

Tests first (must fail) → schema/store/lib → components → route wiring → checkpoint.

## Parallel Execution Examples

- **Phase 1**: T004 ∥ T005 (after T001).
- **Phase 2**: T006 ∥ T007 ∥ T014. After T011: T013 ∥ T012.
- **US1**: T015 ∥ T016; then T017 ∥ T018; then T019 → T020 → T021.
- **US2**: T022 ∥ T023; T024; then T025 ∥ T026 ∥ T027; then T028.
- **US3**: T029 ∥ T030; T031; T032 ∥ T033; then T034.
- **US2 ∥ US3 ∥ US4**: once US1 is done, the three stories touch different files (separate routes/components).
- **US5** (open work): T039 ∥ T040; then T042 → T044 → T045 → T046.
- **Polish**: T047 ∥ T048 ∥ T050.

## Implementation Strategy

### MVP first

1. Phases 1–2 (setup + mock API + typed client).
2. Phase 3 (US1 shell). **Stop and validate locally.** This is the foundation every later screen uses.
3. Phase 4 (US2 worklist). This is the riskiest part (table + server paging + URL state), so
   validate it locally and, if desired, deploy early with `scripts/deploy.sh` → check the timing →
   `scripts/teardown.sh stop`.

### Incremental delivery

- US3 and US4 next (in parallel if desired), then US5 for full deployed verification and evidence,
  then Polish.
- **End every working session with `scripts/teardown.sh stop`** whenever the app was started
  (constitution Principle III), even mid-phase.
- Commit after each phase (constitution: each phase reviewable).

### Suggested `/speckit-implement` batches (remaining work after 2026-12-01)

1. `T039-T040` (walkthrough template, retire P7a/P7c) — no Databricks needed
2. `T042` local run (Lighthouse + walkthrough rehearsal)
3. `T044-T046` (redeploy, a11y + manual walkthrough on the deployed app, verify, teardown stop) — the walkthrough needs you
4. `Phase 8 polish` (T049 needs you)
