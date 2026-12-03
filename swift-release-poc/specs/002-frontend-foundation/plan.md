# Implementation Plan: POC 12 – Frontend Foundation

**Branch**: `002-frontend-foundation` | **Date**: 2026-11-30 (re-planned 2026-12-01) | **Spec**: [spec.md](./spec.md)

**Re-plan 2026-12-01** (constitution v1.1.0, spec amendment of the same date): AG Grid → TanStack
Table v9; Playwright, MSW and `@hey-api/openapi-ts` removed; the API client is hand-maintained.
The current code in `src/frontend` is the source of truth for this plan.

**Input**: Feature specification from `/specs/002-frontend-foundation/spec.md`

## Summary

Replace POC 1's one-card page with the production frontend stack on the same Databricks App
(`swift-hello`):

- an app shell (side nav, top bar with the forwarded user, breadcrumbs, light/dark/system theme in
  a persisted Zustand store, error/loading/not-found pages);
- three pages: Home status cards, a Release worklist (TanStack Table v9, headless and styled with
  shadcn/ui, over server-side pages whose view lives in the URL), and Case detail with a
  Zod-validated decision form posting to a mock endpoint.

The FastAPI backend gains a mock cases API behind a `CaseSource` adapter (500 seeded synthetic
cases, no database). The frontend talks to it only through the typed client in `src/frontend/src/client`
(axios + TanStack Query options). It was first generated from FastAPI's OpenAPI and is now
committed and maintained by hand (research R5).

Deploy, verification and teardown reuse POC 1's bundle and scripts. A new `verify_poc12.py` (incl. API
timing), Lighthouse (accessibility) and a recorded manual walkthrough produce the evidence. Details:
[research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript ~5.8, React 19.3, Node 20 (build/test only); Python ≥3.11
(Apps runtime 3.11.18, POC 1 F-02; local 3.12)

**Primary Dependencies**:
- Front end (new): `@tanstack/react-router` + `@tanstack/router-plugin`, `zustand`,
  `@tanstack/react-table` 9 (headless table; `@tanstack/react-virtual` deferred, R4), `react-hook-form` + `@hookform/resolvers`
  + `zod` 4, `axios`, shadcn/ui (Radix-based, copied in), `lucide-react`, `date-fns` + `date-fns-tz`,
  `echarts` + `echarts-for-react` (one Home status chart). Per `docs/source/Swift_Release_Frontend_Matrix`;
  `react-pdf`/`pdfjs-dist` are deferred to the CoA viewer POC (no PDF in these pages).
- Front end (existing): React 19, Vite 6, Tailwind v4, TanStack Query 5.
- Dev: Vitest + Testing Library + jsdom, `lighthouse`. Removed 2026-12-01: `ag-grid-*`,
  `@hey-api/openapi-ts`, `msw`, `@playwright/test`.
- Back end: unchanged (FastAPI, Pydantic v2, databricks-sdk).
- See research R1.

**Storage**: None. Synthetic data in memory (`MockCaseSource`, seed `20261130`); UI preferences in
browser `localStorage`.

**Testing**: pytest + pytest-cov (≥80% gate); Vitest + Testing Library against the in-house fake
back end `src/test/mockHttp.ts`; Lighthouse accessibility; manual walkthrough with screenshots
(FR-028); `scripts/verify_poc12.py` (P1–P7)

**Target Platform**: Databricks Apps (`swift-hello`, Azure eastus sandbox); latest Chrome and Edge
on desktop (NFR-001)

**Project Type**: Web application (SPA + API in one deployable app), reusing the POC 1 bundle

**Performance Goals**: Worklist page/sort/filter requests ≤ 1 s for 95% of ≥ 20 requests on the
deployed app (SC-002, measured by P6) and no visible wait > 1 s in the manual walkthrough; loading state after 300 ms; Home → decision in < 60 s (SC-004)

**Constraints**:
- Accessibility score ≥ 90 on 3 pages × 2 themes (SC-003);
- free, open-source libraries only (no licensed table features);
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
| V. Security by Default | Workspace sign-in, least privilege, no secrets in code/evidence | ✅ Identity reused from POC 1 | ✅ No new scopes or grants. The bearer token for Lighthouse comes from an env var only and is never stored. Evidence: masked emails, user menu closed in screenshots. Per-user data rules N/A (no user-scoped data, spec FR-026) |
| VI. Verifiable | Backend ≥ 80%; scripted verification → evidence; Vitest for logic | ✅ FR-027–031 | ✅ pytest gate, `verify_poc12.py`, Vitest + Testing Library + `mockHttp.ts` (constitution v1.1.0); manual walkthrough evidence |
| VII. Simplicity | Minimum code; each new dependency justified | ⚠️ Many new front-end dependencies | ✅ Justified below: evaluating this stack *is* the POC. No speculative layers: one adapter (AD-21), no state duplication (R2) |
| Stack section | Matches constitution + frontend matrix | ✅ React 19 + Vite + TS, Tailwind v4 + shadcn/ui, TanStack Router/Query, matrix libraries | ✅ |

**ADR / architecture conflicts flagged** (no blocker):

- **AD-03 (Python 3.12)**: the Apps runtime is 3.11 (POC 1 F-02). Code stays `>=3.11`.
- **AD-04 (React + TypeScript with AG Grid)**: **deviation**. Decision 2026-12-01 replaces AG Grid
  with TanStack Table v9 (free, MIT, headless; R4). The AG Grid Enterprise licence question no
  longer applies to this POC. AD-04 in `SR_App_Architecture.xlsx` needs an update by the
  architecture owner; until then this plan records the deviation.
- **AD-26 / AD-31 (end-to-end tests, smoke test)**: **deviation**. Automated browser e2e is removed
  (2026-12-01); the smoke walkthrough is manual with screenshots (spec FR-028).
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
│   └── verify-cli.md        # verify_poc12.py P1–P7, evidence producers
├── checklists/requirements.md
├── evidence/            # created during implementation
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root: `swift-release-poc/`)

```text
databricks.yml, resources/*.yml          # unchanged (POC 1)
scripts/
├── build.sh                             # npm ci + build (no client generation)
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
├── components.json                      # NEW (shadcn)
├── index.html                           # + pre-mount theme script
├── vite.config.ts                       # + TanStack Router plugin, @ alias
└── src/
    ├── client/                          # NEW (committed, hand-maintained): types, sdk, axios client, query options
    ├── routes/                          # NEW (file-based): __root.tsx, index.tsx, worklist.tsx, cases.$caseId.tsx
    ├── routeTree.gen.ts                 # generated by the router plugin
    ├── components/
    │   ├── ui/                          # shadcn components
    │   ├── shell/                       # AppShell, SideNav, TopBar, UserMenu, ThemeMenu, Breadcrumbs, NotFound, RouteError
    │   ├── worklist/                    # FilterBar, CasesGrid (TanStack Table), Pager, StatusBadge
    │   └── case/                        # CaseHeader, ResultsTable, DecisionForm
    ├── store/ui.ts                      # Zustand (persist) + useResolvedTheme
    ├── lib/                             # api.ts (axios setup), format.ts (date-fns), labels.ts, schemas.ts (zod)
    ├── test/                            # mockHttp.ts (fake back end), handlers, fixtures, render helpers
    ├── main.tsx                         # QueryClient + RouterProvider
    └── index.css                        # Tailwind v4 + shadcn tokens (light/dark)
```

**Structure Decision**: Keep POC 1's single deployable web app (FastAPI serves the built SPA from
`src/backend/static`). Backend features go in a `cases` package next to the POC 1 modules. The
frontend uses file-based routes and feature component folders. The old `App.tsx` / `api.ts` are
replaced by the routes and the typed client. POC 1 tests are moved into the shell/identity
tests.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| POC 12 not in tracker xlsx (Principle I) | The team added this POC on 2026-11-30 to de-risk the frontend before POC 2/8 | User decision 2026-11-30: do not update the xlsx; the spec/plan/OUTCOME in `specs/002-frontend-foundation/` are the POC record |
| ~12 new front-end runtime libraries (Principle VII) | The hypothesis is "this exact stack works on Databricks Apps". Each library is in the frontend matrix | A smaller stack would not test the decision being evaluated |
| Hand-maintained API client (constitution v1.1.0) | Fewer tools; frontend builds without Python | Generation (`@hey-api/openapi-ts`) removed by the 2026-12-01 decision; drift risk is covered by tsc, the Vitest tests and P3–P5 against the real API |
| Lighthouse dev tooling | SC-003 needs a reproducible accessibility score | Manual DevTools audits are not reproducible (Principle VI) |
| Manual walkthrough instead of browser e2e (AD-26/31 deviation) | Decision 2026-12-01 removed Playwright | Screenshots per step + Vitest journey coverage keep it reviewable |
| `CaseSource` adapter (an abstraction before a second implementation) | AD-21 requires every source behind an adapter, and POC 2 replaces the mock | Direct in-router data would be rewritten in POC 2 |
