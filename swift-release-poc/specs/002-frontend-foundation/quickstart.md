# Quickstart & Validation: POC 12 – Frontend Foundation

Run from `swift-release-poc/` on branch `002-frontend-foundation`. Prerequisites are as in POC 1:
Databricks CLI ≥ 1.16 with profile `swift-poc`, `uv`, Node 20. The app `swift-hello`, its bundle,
secret and job already exist from POC 1. No new workspace resources are created.

## 1. One-time local setup

```bash
(cd src/backend && uv sync) && uv sync
(cd src/frontend && npm ci)
```

Lighthouse (`scripts/a11y_poc12.sh`) needs a Chrome/Chromium. The script uses, in order:
`CHROME_PATH`, a system `google-chrome`/`chromium`, or the newest Chromium already in
`~/.cache/ms-playwright/`. It adds `~/.local/pw-libs/root/usr/lib/x86_64-linux-gnu` to
`LD_LIBRARY_PATH` when that folder exists (finding F12-06; override with `PW_LIBS`), and exits 2
with a message if no browser is found.

In WSL the cached Chromium also needs system libraries. Check once:

```bash
~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome --version   # must print a version
```

If it reports a missing `libnss3.so` / `libnspr4.so` / `libasound.so.2`, install them (needs sudo;
the corporate proxy blocks a no-sudo download of the .deb files):

```bash
sudo apt-get update && sudo apt-get install -y libnss3 libnspr4 libasound2t64
```

Learned in T042–T046 (2026-12-01):

- When the libraries are missing, Lighthouse does not name them; it stops with "waiting for dynamic
  debugging port in chrome-err.log". Run the `--version` check above to see the real cause.
- A Windows Chrome cannot be used from WSL (`CHROME_PATH=/mnt/c/.../chrome.exe` fails with "Unable
  to connect to Chrome" in WSL's default NAT network mode).
- Without Lighthouse evidence, `verify_poc12.py` reports P7 SKIP and outcome PARTIAL (finding F12-08).

## 2. Contract and client

The typed client in `src/frontend/src/client` is committed and maintained by hand (research R5);
there is no generation step. It exposes `listCases`, `getCaseSummary`, `getCaseFacets`, `getCase`,
`submitDecision`, `getMe`, `getHealth` and `getSecretStatus` (`contracts/openapi-cases.yaml`).
If a back-end route or model changes, update `src/client` in the same change; `npx tsc -b` and the
Vitest tests (step 3) catch most drift. For a full check, compare the back end's `/openapi.json`
with `types.gen.ts` / `sdk.gen.ts`: every operationId, method and path, every schema's properties
and required flags, and every enum's values (method and 2026-12-01 result in
`evidence/coverage.txt`, T047: no drift).

## 3. Tests (no Databricks needed)

```bash
(cd src/backend && uv run pytest)        # cases API + POC 1 tests, coverage >= 80% gate
uv run pytest                            # verify scripts (POC 1 + POC 12) and job tests
(cd src/frontend && npm test -- --run && npx tsc -b)   # Vitest + Testing Library (fake back end src/test/mockHttp.ts), type check
```

## 4. Run locally

```bash
scripts/build.sh                         # frontend build into src/backend/static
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
scripts/deploy.sh                                   # build -> bundle deploy -> start -> run (~8 min)
export DATABRICKS_BEARER=$(databricks auth token -p swift-poc -o json | python3 -c "import json,sys;print(json.load(sys.stdin)['access_token'])")
APP_URL=https://swift-hello-7405614359250134.14.azure.databricksapps.com
BASE_URL=$APP_URL scripts/a11y_poc12.sh             # Lighthouse accessibility, 3 pages x 2 themes
uv run scripts/verify_poc12.py --profile swift-poc  # P1-P7 (P6 = API timing, SC-002) -> evidence/verify-<UTC>.json|md
unset DATABRICKS_BEARER
```

Then do the **manual walkthrough** (spec FR-028, research R10) in the browser at `$APP_URL`:
copy `evidence/walkthrough-TEMPLATE.md` to `evidence/walkthrough-<UTC>.md` and follow its 12 steps
(Home → status card → worklist page, sort, filter → row → detail → invalid submits → valid submit →
reload → deep link → not found). Save the screenshots to `evidence/screens/` (user menu closed):
light for every step, dark for steps 01, 02, 06 and 12. Record each step's result and any visible
wait over 1 s. Afterwards re-run the leak/PII scan (T048) and check each screenshot by eye: display
name only, no tokens or full emails.

Expected: P1–P7 PASS (P7 = accessibility only; see `contracts/verify-cli.md`), and the
walkthrough record shows every step passed. Reference run 2026-12-01 (`verify-20261201T122342Z`):
P1–P6 PASS, P6 p95 = 230 ms, P7 SKIP (no Lighthouse evidence, F12-08) → PARTIAL.

Single API calls from WSL take about 1 s each (new TLS connection through the corporate proxy,
F12-07); that is not the SC-002 measure. P6 measures over one kept-alive connection, as a browser
does.

If the app proxy rejects bearer tokens for HTML pages (research R10 VERIFY), rerun the Lighthouse
step with `BASE_URL=http://localhost:8000` against step 4's local server, and record this as a
finding.

## 6. Teardown (every session)

```bash
scripts/teardown.sh stop                     # stops compute; its check writes POC 1 evidence (specs/001-…)
uv run scripts/verify_poc12.py --teardown-check   # T1/T2 PASS (SC-009), POC 12 evidence in evidence/
```

The app and its URL are kept; the next session only needs `scripts/deploy.sh`.

## 7. Record the outcome

Write `specs/002-frontend-foundation/evidence/OUTCOME.md` (PASS / FAIL / PARTIAL per SC, findings,
bundle size, stack verdict). The `docs/source/App POC tracker.xlsx` row was waived on 2026-11-30
(T052); OUTCOME.md is the record.
