# Implementation Plan: POC 12 – Frontend Foundation

**Branch**: `002-frontend-foundation` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-frontend-foundation/spec.md`

## Summary

Replace POC 1's one-card page with the production frontend stack on the same Databricks App
(`swift-hello`):

- an app shell (side nav, top bar with the forwarded user, breadcrumbs, light/dark/system theme in
  a persisted Zustand store, error/loading/not-found pages);
- three pages: Home status cards, a Release worklist (AG Grid Community driven as a controlled grid
  over server-side pages whose view lives in the URL), and Case detail with a Zod-validated
  decision form posting to a mock endpoint.

The FastAPI backend gains a mock cases API behind a `CaseSource` adapter (500 seeded synthetic
cases, no database). The frontend talks to it only through a client generated from FastAPI's
OpenAPI by `@hey-api/openapi-ts` (axios + TanStack Query plugins).

Deploy, verification and teardown reuse POC 1's bundle and scripts. A new `verify_poc12.py`, plus
Playwright (walkthrough, timing) and Lighthouse (accessibility), produce the evidence. Details:
[research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript ~5.8, React 19.3, Node 20 (build/test only); Python ≥3.11
(Apps runtime 3.11.18, POC 1 F-02; local 3.12)

**Primary Dependencies**:
- Front end (new): `@tanstack/react-router` + `@tanstack/router-plugin`, `zustand`,
  `ag-grid-community` + `ag-grid-react` (Community only), `react-hook-form` + `@hookform/resolvers`
  + `zod` 4, `axios`, shadcn/ui (Radix-based, copied in), `lucide-react`, `date-fns` + `date-fns-tz`,
  `echarts` + `echarts-for-react` (one Home status chart). Per `docs/source/Swift_Release_Frontend_Matrix`;
  `react-pdf`/`pdfjs-dist` are deferred to the CoA viewer POC (no PDF in these pages).
- Front end (existing): React 19, Vite 6, Tailwind v4, TanStack Query 5.
- Dev: `@hey-api/openapi-ts`, `msw`, `@playwright/test`, `lighthouse`.
- Back end: unchanged (FastAPI, Pydantic v2, databricks-sdk).
- See research R1.

**Storage**: None. Synthetic data in memory (`MockCaseSource`, seed `20261130`); UI preferences in
browser `localStorage`.

**Testing**: pytest + pytest-cov (≥80% gate); Vitest + Testing Library + msw; Playwright
(Chromium) e2e and timing; Lighthouse accessibility; `scripts/verify_poc12.py` (P1–P7)

**Target Platform**: Databricks Apps (`swift-hello`, Azure eastus sandbox); latest Chrome and Edge
on desktop (NFR-001)

**Project Type**: Web application (SPA + API in one deployable app), reusing the POC 1 bundle

**Performance Goals**: Worklist page/sort/filter → rows shown ≤ 1 s for 95% of 20 changes on the
deployed app (SC-002); loading state after 300 ms; Home → decision in < 60 s (SC-004)

**Constraints**:
- Accessibility score ≥ 90 on 3 pages × 2 themes (SC-003);
- no Enterprise grid features;
- no new workspace resources;
- POC 1 checks still pass (SC-008);
- synthetic data only;
- app stopped after each session (SC-009).

**Scale/Scope**: 500 cases, 3 pages + shell, 5 new endpoints, 1 persona, 2 test users max

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Pre-research | Post-design |
|---|---|---|---|
| I. Prove-or-Disprove | One tracker POC, numbered and phased; measurable PASS/FAIL; ADR trace; evidence folder | ✅ (waiver) POC 12 is not in the tracker xlsx; the user waived the tracker update on 2026-11-30 and this plan/spec is the POC record. Measurable SC-001..010 and AD/NFR trace present | ✅ (waiver) `verify_poc12.py` P1–P7 map to SC; `evidence/OUTCOME.md` |
| II. Synthetic Data Only | Seeded, reproducible data; no real data | ✅ FR-021 | ✅ `MockCaseSource` fixed seed; fictitious names (data-model.md) |
| III. Cost Discipline | Stop billed resources; teardown task | ✅ FR-025, SC-009 | ✅ Reuses stopped `swift-hello`; `teardown.sh stop` each session; no new resources |
| IV. Infrastructure as Code | Bundle + CLI ≥ 1.16, no click-ops | ✅ | ✅ No bundle change; deploy via `scripts/deploy.sh` |
| V. Security by Default | Workspace sign-in, least privilege, no secrets in code/evidence | ✅ Identity reused from POC 1 | ✅ No new scopes or grants. The bearer token for e2e/Lighthouse comes from an env var only and is never stored. Evidence: masked emails, user menu closed in screenshots. Per-user data rules N/A (no user-scoped data, spec FR-026) |
| VI. Verifiable | Backend ≥ 80%; scripted verification → evidence; Vitest for logic | ✅ FR-027–031 | ✅ pytest gate, `verify_poc12.py`, Vitest + msw, Playwright |
| VII. Simplicity | Minimum code; each new dependency justified | ⚠️ Many new front-end dependencies | ✅ Justified below: evaluating this stack *is* the POC. No speculative layers: one adapter (AD-21), no state duplication (R2) |
| Stack section | Matches constitution + frontend matrix | ✅ React 19 + Vite + TS, Tailwind v4 + shadcn/ui, TanStack Router/Query, matrix libraries | ✅ |

**ADR / architecture conflicts flagged** (no blocker):

- **AD-03 (Python 3.12)**: the Apps runtime is 3.11 (POC 1 F-02). Code stays `>=3.11`.
- **AD-04 (AG Grid)**: only Community features are used. The server-side row model and Excel export
  are Enterprise (licence decision open), so the grid is used in controlled mode over server pages
  (R4). This result feeds the licence decision.
- **AD-20 (dashboards are AI/BI)**: the Home cards are counts only, not a dashboard substitute.
- **NFR-001 (FRS recommends excluding WCAG)**: the accessibility ≥ 90 target is a POC quality bar,
  not a compliance claim.
- **AD-23 (optimistic locking)**: only the UX is shown (mock 409). Real locking is POC 2.

**Result**: PASS with justified deviations (Complexity Tracking). Gate to implement additionally
requires `/speckit-analyze` with no CRITICAL issues.

## Project Structure

### Documentation (this feature)

```text
specs/002-frontend-foundation/
├── plan.md              # This file
├── research.md          # Phase 0: R1–R12
├── data-model.md        # Phase 1: entities, enums, query params, UI prefs
├── quickstart.md        # Phase 1: setup, tests, local run, deploy + verify, teardown
├── contracts/
│   ├── openapi-cases.yaml   # 5 new endpoints + schemas
│   ├── ui-routes.md         # routes, shell elements, accessible names, store
│   └── verify-cli.md        # verify_poc12.py P1–P7, browser evidence producers
├── checklists/requirements.md
├── evidence/            # created during implementation
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root: `swift-release-poc/`)

```text
databricks.yml, resources/*.yml          # unchanged (POC 1)
scripts/
├── build.sh                             # + npm run gen:api before the build
├── export_openapi.py                    # NEW: create_app().openapi() -> src/frontend/openapi.json
├── verify_poc12.py                      # NEW: P1–P7 (imports verify_poc1)
├── a11y_poc12.sh                        # NEW: Lighthouse accessibility -> evidence/a11y-<UTC>.json
└── tests/test_verify_poc12.py           # NEW
src/backend/
├── app/
│   ├── main.py                          # + include cases router; operation_ids on POC 1 routes
│   ├── models.py                        # unchanged POC 1 models
│   └── cases/                           # NEW
│       ├── models.py                    # ReleaseCase, CaseDetail, CasePage, CaseSummary, CaseFacets, Decision*
│       ├── source.py                    # CaseSource protocol + MockCaseSource (seeded) + get_case_source()
│       └── router.py                    # /api/cases, /summary, /facets, /{id}, /{id}/decision
└── tests/
    ├── test_cases_api.py                # NEW
    └── test_case_source.py              # NEW
src/frontend/
├── openapi.json                         # NEW (generated, committed)
├── openapi-ts.config.ts                 # NEW
├── components.json                      # NEW (shadcn)
├── playwright.config.ts                 # NEW
├── e2e/smoke.spec.ts, e2e/timing.spec.ts  # NEW
├── index.html                           # + pre-mount theme script
├── vite.config.ts                       # + TanStack Router plugin, @ alias
└── src/
    ├── client/                          # NEW (generated, committed): types, sdk, axios client, query options
    ├── routes/                          # NEW (file-based): __root.tsx, index.tsx, worklist.tsx, cases.$caseId.tsx
    ├── routeTree.gen.ts                 # generated by the router plugin
    ├── components/
    │   ├── ui/                          # shadcn components
    │   ├── shell/                       # AppShell, SideNav, TopBar, UserMenu, ThemeMenu, Breadcrumbs, NotFound, RouteError
    │   ├── worklist/                    # FilterBar, CasesGrid, Pager
    │   └── case/                        # CaseHeader, ResultsTable, DecisionForm
    ├── store/ui.ts                      # Zustand (persist) + useResolvedTheme
    ├── lib/                             # api.ts (axios setup), format.ts (date-fns), labels.ts, schemas.ts (zod)
    ├── test/                            # msw handlers + fixtures, render helpers
    ├── main.tsx                         # QueryClient + RouterProvider
    └── index.css                        # Tailwind v4 + shadcn tokens (light/dark)
```

**Structure Decision**: Keep POC 1's single deployable web app (FastAPI serves the built SPA from
`src/backend/static`). Backend features go in a `cases` package next to the POC 1 modules. The
frontend uses file-based routes and feature component folders. The old `App.tsx` / `api.ts` are
replaced by the routes and the generated client. POC 1 tests are moved into the shell/identity
tests.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| POC 12 not in tracker xlsx (Principle I) | The team added this POC on 2026-11-30 to de-risk the frontend before POC 2/8 | User decision 2026-11-30: do not update the xlsx; the spec/plan/OUTCOME in `specs/002-frontend-foundation/` are the POC record |
| ~12 new front-end runtime libraries (Principle VII) | The hypothesis is "this exact stack works on Databricks Apps". Each library is in the frontend matrix | A smaller stack would not test the decision being evaluated |
| Generated API client committed to git | Readable reviews; frontend builds without Python | Generating only at build time hides contract changes from review |
| Playwright + Lighthouse dev tooling | SC-002/003 need browser-level timing and an accessibility score | Manual stopwatch/DevTools is not reproducible (Principle VI) |
| `CaseSource` adapter (an abstraction before a second implementation) | AD-21 requires every source behind an adapter, and POC 2 replaces the mock | Direct in-router data would be rewritten in POC 2 |
