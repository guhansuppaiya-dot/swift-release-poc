# Deploy & Start `swift-hello` (POC 1 + POC 12) – Databricks CLI commands

Step-by-step CLI commands that do the same as `scripts/deploy.sh`. Run them from `swift-release-poc/` using the `swift-poc` profile (Databricks CLI ≥ 0.250). A full `scripts/deploy.sh` (build, upload, start, deploy) took about 8 minutes on 2026-12-01.

App URL: https://swift-hello-7405614359250134.14.azure.databricksapps.com

---

## 0. Prerequisites (once per machine)

```bash
databricks --version                                   # must be >= 0.250 (v1.16.1 tested)
databricks auth login --host https://adb-7405614359250134.14.azuredatabricks.net --profile swift-poc
databricks current-user me -p swift-poc                # confirms login
```

## 1. Build (the deploy uploads whatever has been built)

```bash
cd /mnt/d/ELC_App_POC/swift-release-poc
(cd src/frontend && npm ci && npm run build)          # writes the UI into src/backend/static/
(cd src/backend && uv export --no-hashes --no-dev --no-header --frozen > requirements.txt)
```

There is no API client generation step: `src/frontend/src/client` is maintained by hand since 2026-12-01. When a back-end route or model changes, update the client in the same change (see `specs/002-frontend-foundation/quickstart.md` §2).

## 2. Upload with the bundle

```bash
databricks bundle validate -t dev
databricks bundle deploy   -t dev
```

This uploads the code and applies `resources/app.yml` (permissions, description). It does **not** start the app.

## 2b. Secret (first deploy only)

The first `bundle deploy` creates scope `swift-poc-guhan`, but the app update fails with "Secret ... does not exist" until the key has a value. Put a made-up value once, then run `bundle deploy` again:

```bash
databricks secrets put-secret swift-poc-guhan demo-key --string-value "synthetic-$(date +%s)" -p swift-poc
databricks bundle deploy -t dev
```

## 3. Start the compute (only if it is STOPPED)

```bash
databricks apps get swift-hello -p swift-poc          # check compute_status.state
databricks apps start swift-hello -p swift-poc        # waits until compute is ACTIVE (~2-3 min)
```

## 4. Deploy the uploaded code to the app

```bash
databricks bundle run swift_release_app -t dev
```

You can use the plain apps command instead of the bundle:

```bash
databricks apps deploy swift-hello -p swift-poc \
  --source-code-path "/Workspace/Users/$(databricks current-user me -p swift-poc -o json | python3 -c 'import json,sys;print(json.load(sys.stdin)["userName"])')/.bundle/swift-release-poc/dev/files/src/backend"
```

## 4b. Run the secret-check job (serverless)

```bash
databricks bundle run poc1_secret_check -t dev       # prints SECRET_READ=OK
```

## 5. Check it

```bash
databricks apps get swift-hello -p swift-poc          # app_status RUNNING, compute ACTIVE
databricks apps list-deployments swift-hello -p swift-poc
databricks apps logs swift-hello -p swift-poc         # startup / uvicorn logs
uv run scripts/verify_poc1.py --profile swift-poc     # V1–V8 PASS
```

Then open the app URL in a browser.

## 5b. POC 12 checks (frontend)

```bash
export DATABRICKS_BEARER=$(databricks auth token -p swift-poc -o json | python3 -c "import json,sys;print(json.load(sys.stdin)['access_token'])")
APP_URL=https://swift-hello-7405614359250134.14.azure.databricksapps.com
BASE_URL=$APP_URL scripts/a11y_poc12.sh               # Lighthouse accessibility, 3 pages x 2 themes -> evidence/a11y-<UTC>.json
uv run scripts/verify_poc12.py --profile swift-poc    # P1–P7 (P1 re-runs V1–V8; P6 = API timing; P7 reads the newest a11y file)
unset DATABRICKS_BEARER                               # the token is never written to disk
```

- **Lighthouse** needs a Linux Chrome/Chromium (WSL: see quickstart §1; a Windows Chrome via `CHROME_PATH` does not work from WSL). Without it, P7 is SKIP and the outcome is PARTIAL (finding F12-08).
- **Manual walkthrough** (replaces the browser e2e tests): while the app is running, copy `specs/002-frontend-foundation/evidence/walkthrough-TEMPLATE.md` to `walkthrough-<UTC>.md`, do its 12 steps at `$APP_URL`, and save the screenshots in `evidence/screens/` with the user menu closed.

## 6. Stop when you're done (stops billing)

```bash
databricks apps stop swift-hello -p swift-poc
# or: scripts/teardown.sh stop    (stop + POC 1 teardown check, evidence in specs/001-…)
uv run scripts/verify_poc12.py --teardown-check       # POC 12 teardown evidence (T1/T2) in specs/002-…
```

---

## Notes

- **Code-only change:** repeat steps 1 → 2 → 4. Step 3 is only needed when the compute is stopped.
- **One-step alternative:** `scripts/deploy.sh` runs steps 1–4 for you.
- **Bind (already done; it is stored in the workspace):** if `bundle deploy` ever says it would *create* `swift-hello`, run this once and deploy again:

  ```bash
  databricks bundle deployment bind swift_release_app swift-hello -t dev --auto-approve
  ```

- **Destroy (end of POC only; can't be undone):** deletes `swift-hello` and its URL, the job, and the `swift-poc-guhan` scope with its secret.

  ```bash
  databricks bundle destroy -t dev --auto-approve     # or: scripts/teardown.sh destroy
  ```

- See `specs/001-databricks-app-baseline/RUNBOOK.md` for troubleshooting.
