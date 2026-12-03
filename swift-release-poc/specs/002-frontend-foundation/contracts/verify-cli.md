# Contract: Verification for POC 12

## `scripts/verify_poc12.py`

```bash
uv run scripts/verify_poc12.py [--profile swift-poc] [--app swift-hello] \
  [--evidence-dir specs/002-frontend-foundation/evidence] [--teardown-check]
```

Reuses `verify_poc1` (`Context`, `CheckResult`, `EvidenceRecord`, `write_evidence`, `mask_email`).
Same exit codes: 0 = no FAIL, 1 = any FAIL, 2 = configuration/auth error. Writes
`evidence/verify-<UTC>.json|md`.

| ID | Check | Pass rule | Traces |
|---|---|---|---|
| P1 | POC 1 regression | All POC 1 checks V1–V8 PASS (run in-process against the same app) | SC-008, FR-024 |
| P2 | Deep links | `GET /`, `/worklist?status=posted&page=2`, `/cases/<first case id>`, `/no-such-page` → 200 `text/html` with the SPA root element | SC-001, FR-006 |
| P3 | Data consistency | `/api/cases/summary` total = 500 and sum(by_status) = total; for each status, `listCases(status=s).total` = summary count | SC-010, FR-019, FR-021 |
| P4 | Paging contract | `page_size=50` returns ≤ 50 items; `page=999` clamps to the last page; sort asc/desc of `created_at` are mutually reversed on page 1 | FR-008, FR-009 |
| P5 | Decision mock | empty body → 422; reject without reason → 422; stale version → 409; valid approve → 202 with `preview=true`; GET of the case afterwards shows the same status and version | FR-015–017, SC-005 |
| P6 | API round-trip timing | 20 list requests with varied page/sort/filter: p95 < 1000 ms | SC-002 (primary measure since 2026-12-01) |
| P7 | Accessibility evidence | Newest `evidence/a11y-*.json` has score ≥ 90 for each of 3 pages × 2 themes. Missing file → SKIP (outcome PARTIAL) | SC-003 |
| ~~P7a~~ / ~~P7c~~ | Retired 2026-12-01 | Browser timing (`worklist-timing-*.json`) and e2e (`e2e-*.json`) files are no longer produced (Playwright removed) and are no longer read or reported (T040). SC-002 → P6 + walkthrough; SC-007 → walkthrough record | — |

`--teardown-check`: T1/T2 as in POC 1 (compute STOPPED, no active job runs). SC-009.

## Evidence producers

| Command / step | Writes | Notes |
|---|---|---|
| `scripts/a11y_poc12.sh` (`BASE_URL` = app URL, `DATABRICKS_BEARER` from `databricks auth token`) | `evidence/a11y-<UTC>.json` (`{page, theme, score}` × 6) | Lighthouse, accessibility category only. Browser: `CHROME_PATH`, else system Chrome/Chromium, else cached `~/.cache/ms-playwright` Chromium (+ `~/.local/pw-libs` on `LD_LIBRARY_PATH`); exit 2 if none (quickstart §1). Token from env only, never written |
| Manual walkthrough (spec FR-028) | `evidence/walkthrough-<UTC>.md` (step, result, visible wait > 1 s?), screenshots `evidence/screens/<step>-<theme>.png` | Replaces `npm run e2e` (removed 2026-12-01) |

Evidence must never contain tokens or full emails. Screenshots are taken with the user menu closed,
so only the display name is visible (as in POC 1's user screenshots).
