# POC 12 Outcome – Frontend Foundation

> **DRAFT (2026-12-01).** The manual walkthrough (T044), the Lighthouse accessibility audit
> (T042/T044) and the manual checks (T049) are **pending**. Rows marked *Pending* are updated
> when that evidence is saved; the overall result is final only after that.

**Tracker**: App POC tracker, POC #12 (row waived, T052: this file is the record) |
**Feature**: `002-frontend-foundation` | **Dates**: 2026-11-30 (build, first deploy) –
2026-12-01 (stack change, redeploy, verify) | **Workspace**: Azure sandbox `adb-7405614359250134`,
app `swift-hello` | **Data**: synthetic only (MockCaseSource, 500 cases, seed 20261130)

## Result

**PARTIAL (automated: PASS).** On the deployed app, the verify script has no failures:
P1–P6 PASS and P7 SKIP. The quality gates also pass. Four items need evidence that isn't recorded yet:

| Pending | Blocks | How it closes |
|---|---|---|
| Manual walkthrough, 12 steps + screenshots (T044) | SC-002 (on-screen part), SC-007 | Next browser session: redeploy, fill `walkthrough-<UTC>.md`, save `screens/`, re-run the T048 scan |
| Lighthouse accessibility, 3 pages × 2 themes (T042/T044) | SC-003 | Install `libnss3 libnspr4 libasound2t64` (sudo), run `scripts/a11y_poc12.sh`, re-run verify (F12-08) |
| Manual checks (T049) | SC-004, SC-006, NFR-001 (Edge) | Same browser session |
| Final teardown (T053) | SC-009 for that session | `scripts/teardown.sh stop` + `verify_poc12.py --teardown-check` |

Note: `walkthrough-20261201T11007.md` is an unfilled copy of the template, with no results and no
`screens/` folder. It is not counted as evidence. Rename it to the full `<YYYYMMDDTHHMMSSZ>` form
when it is filled in.

**Recommendation (on current evidence)**: the stack can deliver Swift Release's core screens on
Databricks Apps with no new infrastructure. Keep it for the real build, with TanStack Table v9 in
place of AG Grid (see "Table library" below). The fallback is **not needed** so far. Confirm this
after the pending accessibility and walkthrough evidence.

## Success criteria

| ID | Criterion (short) | Result | Evidence |
|---|---|---|---|
| SC-001 | One-step deploy; Home, worklist, case detail load at the app URL in a new tab | **PASS** (automated). `scripts/deploy.sh` took 455 s; deep links `/`, `/worklist?status=posted&page=2`, `/cases/<id>`, `/no-such-page` return 200 text/html. The on-screen check is walkthrough steps 01, 06 and 11 (pending) | `deploy.txt`, P2 in `verify-20261201T122342Z` |
| SC-002 | ≥ 20 timed list requests: 95% within 1 s; no visible wait > 1 s in the walkthrough | **PARTIAL**: the measured part passes (n = 20, p95 = 230 ms, p50 = 226 ms). The on-screen part is pending (T044) | P6, F12-07 |
| SC-003 | Accessibility ≥ 90 on 3 pages × light/dark | **Pending**: Chromium cannot start in WSL, so no Lighthouse evidence yet | P7 SKIP, F12-08 |
| SC-004 | First-time user, Home → case → valid decision in < 60 s | **Pending** (T049) | `manual-checks.md` (to add) |
| SC-005 | 100% of invalid submissions blocked with a message next to the problem; 0 reach the mock as valid | **PASS**: API rejects empty (422), Reject without a reason (422) and a stale version (409); only a valid Approve gets 202 with `preview=true`, and the state is unchanged. Vitest covers the inline errors (Decision, Reason), the 409 conflict alert and the 422 message | P5, `CaseDetail.test.tsx`, `decisionSchema.test.ts` |
| SC-006 | Appearance survives 5/5 reloads and a browser restart | **Pending** (T049). Supporting: Vitest checks that the theme switch toggles `html.dark` and that the UI store persists it | `AppShell.test.tsx`, `ui.test.ts` |
| SC-007 | Front-end tests pass; walkthrough recorded; back-end coverage ≥ 80% | **PARTIAL**: Vitest 70/70 PASS, `tsc` clean, back-end coverage 99.72%. The walkthrough is pending (T044) | `coverage.txt` |
| SC-008 | POC 1 checks still PASS after the new frontend | **PASS**: V1–V8 all PASS on the TanStack build | P1 in `verify-20261201T122342Z` |
| SC-009 | Compute stopped within 10 min of each session | **PASS** for every session so far: compute STOPPED and 0 active runs | `verify-20261130T135441Z-teardown`, `verify-20261201T122646Z-teardown` |
| SC-010 | Home card counts = worklist totals per status, 100% | **PASS**: total 500; all 7 statuses consistent | P3 |

Verification runs:
- `verify-20261201T122342Z` (TanStack build): **PARTIAL**. P1–P6 PASS, P7 SKIP.
- Earlier runs on the AG Grid build are kept for transparency:
  - `verify-20261130T133050Z`: P6 FAIL before the keep-alive fix (F12-07).
  - `verify-20261130T133256Z`.

Quality gates (`coverage.txt`):
- Back end: 78 tests, 99.72% coverage (gate ≥ 80%).
- Scripts and job: 69 tests.
- Front end: 70 Vitest tests.
- ruff and `tsc` clean.
- `npm audit --omit=dev`: 0 vulnerabilities. The full audit's 10 high issues are in the dev-only Lighthouse tool (F12-01).
- Client drift check: 0 differences.

Leak/PII scan (`leak-scan.txt`): 235 committable files, 0 matches. Screenshots will be re-scanned after T044.

## Bundle size (production build, `deploy.txt`)

| Build | Static bundle | Worklist chunk (raw / gzip) |
|---|---|---|
| AG Grid (2026-11-30) | 2.1 MB | 812.26 kB / 231.13 kB |
| TanStack Table v9 (2026-12-01) | **1.4 MB** | **38.52 kB / 12.19 kB** |

The two largest chunks are `index` (665 kB raw / 215 kB gzip) and `routes` (527 kB / 181 kB).
They are above Vite's 500 kB warning. This is acceptable for an internal POC; code splitting can
be tuned in the real build.

## Stack verdict

| Library | Verdict | Notes |
|---|---|---|
| React 19 + TypeScript (~5.8) + Vite | Keep | No issues; AD-04 holds |
| Tailwind CSS v4 + shadcn/ui (Radix) | Keep | Review the CLI diff after every `shadcn add` (F12-03) |
| TanStack Router | Keep | Type-safe search params gave deep links and URL clean-up. Derive canonical search from one source (F12-05) |
| TanStack Query | Keep | Caching and refetching for every page; works with the hand-maintained client |
| TanStack Table v9 | **Keep (replaces AG Grid)** | Headless, MIT. Server-side sort and paging; row click and Enter open the case. v9 API is `useTable` + `tableFeatures` (v8's `useReactTable` is only in `/legacy`) |
| TanStack Virtual | Deferred | Not needed: pages are ≤ 100 rows (server paging). Re-evaluate if a screen shows thousands of rows at once |
| Zustand | Keep | UI preferences (theme, collapsed nav) persisted |
| axios | Keep | HTTP client under the typed client; its adapter hook also hosts the test fake back end |
| React Hook Form + Zod | Keep | Decision form validation and inline messages (SC-005) |
| Apache ECharts | Keep | Home status chart. Lineage graph not exercised here |
| date-fns / date-fns-tz | Keep | UTC stored, local time with zone shown (AD-24) |
| lucide-react | Keep | Icons |
| Vitest + Testing Library + `mockHttp.ts` | Keep | 70 tests. The in-house fake back end replaced MSW with no loss of coverage |
| Lighthouse | Keep as a local tool | Dev-only; needs a Linux Chromium (F12-06, F12-08). Not deployed |
| AG Grid Community | Removed 2026-12-01 | Worked without Enterprise (F12-04), but heavy (812 kB worklist chunk) and the ADR licence caveat no longer applies |
| Playwright | Removed 2026-12-01 | Replaced by the manual walkthrough (AD-26/AD-31 deviation below) |
| MSW | Removed 2026-12-01 | Replaced by `src/test/mockHttp.ts` |
| @hey-api/openapi-ts | Removed 2026-12-01 | Client maintained by hand. **Risk**: drift from the API. Mitigation: `tsc`, Vitest and the T047 drift check (0 differences) |

## Table library

TanStack Table v9 replaced AG Grid on 2026-12-01. No licence is needed (MIT), and the worklist
behaviour is unchanged:
- server-side sort, cycling ascending → descending → none;
- paging with 25/50/100 rows;
- row click or Enter opens the case;
- the `data-query-key` rows-ready hook.

The worklist chunk shrank from 812 kB to 38.5 kB. AG Grid Community remains a fallback if a later
screen (for example POC 8) needs features a headless table would make expensive to build, such as
in-grid editing or pivoting.

**Deviation AD-04**: the ADR names AG Grid. **Request to the architecture owner**: update AD-04 in
`docs/source/SR_App_Architecture.xlsx` to "TanStack Table (headless) + shadcn/ui; AG Grid Community
as an alternative", with the reason above.

## Deviation AD-26 / AD-31 (end-to-end testing)

Automated browser end-to-end tests (Playwright) were removed on 2026-12-01. Instead:
- the end-to-end smoke is a **manual walkthrough** of 12 steps on the deployed app, with screenshots;
- the speed target is measured by API timing (P6);
- unit and component tests run in Vitest against the in-house fake back end.

This is weaker than an automated e2e gate in CI. For the real build, either accept manual release
walkthroughs or bring back a browser e2e tool for CI only. This is an open decision for the
architecture owner.

## Findings (details in `findings.md`)

| ID | Finding | Impact on the real build |
|---|---|---|
| F12-01 | npm audit high issues are dev-only (Lighthouse chain); shipped bundle 0 | Audit with `--omit=dev` as the gate; revisit if Lighthouse runs in CI |
| F12-02 | Installed versions differed slightly from research R1 | None (two of those tools are removed now) |
| F12-03 | shadcn/ui CLI pulled in wrong imports (`cn` package, `next-themes`) | Review every `shadcn add` diff |
| F12-04 | AG Grid Community needs explicit API modules | Superseded: AG Grid removed. Still valid if AG Grid comes back |
| F12-05 | TanStack Router URL-rewrite effects need one source of truth | Coding guideline for search-param handling |
| F12-06 | Chromium in WSL needs system libraries (libnss3, libnspr4, libasound2) | Dev machines and CI images need them for Lighthouse |
| F12-07 | API latency ~240 ms; a new TLS connection through the corporate proxy adds ~1 s | Keep connections alive; measure the way a browser does (P6) |
| F12-08 | Deployed verify PARTIAL: P7 accessibility not measured (Chromium blocked) | Closes with sudo install + Lighthouse run |

## Traceability

| ID | Topic | What POC 12 showed |
|---|---|---|
| AD-04 | React + TypeScript front end | Confirmed: React 19 + Vite + TS SPA with the matrix stack. **Deviation**: TanStack Table instead of AG Grid |
| AD-20 | KPI dashboards via embedded AI/BI dashboards | Not a substitute: Home shows simple status counts and one chart. Real dashboards are POC 11 |
| AD-21 | Every source behind an adapter with a mock | Confirmed: pages use the `CaseSource` adapter with `MockCaseSource`; a real source can replace it without page changes (FR-022) |
| AD-23 | Optimistic locking | Confirmed (mock): the case version is shown; a stale version gets 409 and the page asks for a refresh (P5, Vitest) |
| AD-24 | UTC stored, local time shown | Confirmed: API returns UTC; detail shows local time with zone (Vitest) |
| AD-26 / AD-31 | Tests and coverage gates; e2e smoke | Unit/component tests + coverage gate PASS. E2E is a manual walkthrough (**deviation**, pending T044) |
| NFR-001 | Persona navigation, drill-down, latest Chrome + Edge | Nav, breadcrumbs, Home → worklist → case drill-down in place (Vitest, P2/P3). Chrome + Edge check pending (T049) |
| NFR-024 | Server-side paging | Confirmed: 25/50/100 page sizes, out-of-range pages clamped, sort reversal (P4); p95 230 ms (P6) |

## Fallback (if a pending item fails)

- **Accessibility < 90**: fix the failing audits (most likely contrast or labels in the new table
  markup) and re-run. This doesn't change the stack verdict.
- **Visible waits > 1 s in the walkthrough**: check the cache settings (TanStack Query `staleTime`,
  prefetch on hover) and connection reuse. P6 already shows the API is fast enough.
- **Table limits in later POCs**: use AG Grid Community (no Enterprise) for that screen only.
- **Whole-stack failure**: not indicated by any evidence so far.
