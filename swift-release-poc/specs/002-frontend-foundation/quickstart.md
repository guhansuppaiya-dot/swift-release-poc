# Quickstart & Validation: POC 12 – Frontend Foundation

Run from `swift-release-poc/` on branch `002-frontend-foundation`. Prerequisites are as in POC 1:
Databricks CLI ≥ 1.16 with profile `swift-poc`, `uv`, Node 20. The app `swift-hello`, its bundle,
secret and job already exist from POC 1. No new workspace resources are created.

## 1. One-time local setup

```bash
(cd src/backend && uv sync) && uv sync
(cd src/frontend && npm ci && npx playwright install chromium)   # browser for e2e + Lighthouse
```

If Chromium fails to start in WSL because of missing system libraries, run
`sudo npx playwright install-deps chromium` once.

## 2. Contract and client

```bash
(cd src/frontend && npm run gen:api)     # exports FastAPI OpenAPI -> openapi.json -> src/client/
git diff --stat src/frontend/src/client  # expect no diff after a clean generate
```

Expected: the generated client contains `listCases`, `getCaseSummary`, `getCaseFacets`,
`getCase`, `submitDecision`, `getMe`, `getHealth` and `getSecretStatus`
(`contracts/openapi-cases.yaml`).

## 3. Tests (no Databricks needed)

```bash
(cd src/backend && uv run pytest)        # cases API + POC 1 tests, coverage >= 80% gate
uv run pytest                            # verify scripts (POC 1 + POC 12) and job tests
(cd src/frontend && npm test -- --run && npx tsc -b)   # Vitest + msw, type check
```

## 4. Run locally

```bash
scripts/build.sh                         # gen:api + frontend build into src/backend/static
(cd src/backend && DATABRICKS_HOST=adb-7405614359250134.14.azuredatabricks.net \
  uv run uvicorn app.main:app --port 8000)
```

Open http://localhost:8000. All pages work with synthetic data. The top bar shows "Not signed in
through the workspace" because there is no Databricks proxy locally. For hot reload, run
`npm run dev` in `src/frontend` (port 5173, proxies `/api` to 8000).

Manual checks (spec User Stories 1–4):

1. Switch to Dark and reload 5 times: it stays dark, with no light flash (SC-006).
2. Collapse the navigation and reload: it stays collapsed.
3. Home: click "Posted: N cases". The worklist shows N cases and the URL has `status=posted` (SC-010).
4. Worklist: sort, filter and page. Copy the URL to a new tab and the same view appears. Visit
   `/worklist?page=abc&status=bogus`: the defaults load and the URL is cleaned.
5. Click a row to open the detail. Submit empty (error), then Reject with "short" (error), then
   Approve (preview confirmation). Reload: the status and version are unchanged.
6. Visit `/cases/00000000-0000-0000-0000-000000000000` ("Case not found") and `/nope` ("Page not found").

## 5. Deploy and verify on Databricks

```bash
scripts/deploy.sh                                   # build (incl. gen:api) -> bundle deploy -> start -> run
export DATABRICKS_BEARER=$(databricks auth token -p swift-poc -o json | python3 -c "import json,sys;print(json.load(sys.stdin)['access_token'])")
APP_URL=https://swift-hello-7405614359250134.14.azure.databricksapps.com
(cd src/frontend && BASE_URL=$APP_URL npm run e2e)  # smoke walkthrough + 20-sample timing + screenshots
BASE_URL=$APP_URL scripts/a11y_poc12.sh             # Lighthouse accessibility, 3 pages x 2 themes
uv run scripts/verify_poc12.py --profile swift-poc  # P1-P7 -> evidence/verify-<UTC>.json|md
unset DATABRICKS_BEARER
```

Expected: P1–P7 PASS. The outcome is PASS, or PARTIAL if browser evidence had to fall back to the
local build (research R10).

If the app proxy rejects bearer tokens for HTML pages (research R10 VERIFY), rerun the e2e and
Lighthouse steps with `BASE_URL=http://localhost:8000` against step 4's local server (Playwright
injects the `X-Forwarded-*` headers), and record this as a finding.

## 6. Teardown (every session)

```bash
scripts/teardown.sh stop        # compute STOPPED + no active runs (T1/T2 PASS), SC-009
```

## 7. Record the outcome

Write `specs/002-frontend-foundation/evidence/OUTCOME.md` (PASS / FAIL / PARTIAL per SC, findings,
bundle size, stack verdict). Add the POC 12 row to `docs/source/App POC tracker.xlsx`.
