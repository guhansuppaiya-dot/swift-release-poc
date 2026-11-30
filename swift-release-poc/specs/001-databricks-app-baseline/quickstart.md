# Quickstart & Validation: POC 1 – Databricks Apps Deployment Baseline

Run guide that proves the feature end to end. Names and keys: see
[contracts/bundle-resources.md](./contracts/bundle-resources.md). Checks: see
[contracts/verify-cli.md](./contracts/verify-cli.md).

## 0. Prerequisites (once per machine)

```bash
databricks --version                  # MUST be v1.16+ (old v0.18 in ~/.local/bin must not shadow it)
databricks current-user me -p swift-poc
node --version                        # 20+
uv --version                          # Python via uv; local 3.12
```

Two test users (A = Guhan, B = Darshan) exist in the workspace; at least one is in `elc-group`.

## 1. Build locally

```bash
cd /mnt/d/ELC_App_POC/swift-release-poc
(cd src/frontend && npm ci && npm run build)        # outputs to src/backend/static/
(cd src/backend && uv sync && uv export --no-hashes --no-dev > requirements.txt)
(cd src/backend && uv run pytest --cov=app --cov-fail-under=80)
(cd src/frontend && npm test -- --run)
```

**Expect**: build succeeds, `src/backend/static/index.html` exists, coverage ≥ 80%.

## 2. Validate, bind, deploy (first time)

```bash
databricks bundle validate -t dev
databricks bundle deployment bind swift_release_app swift-hello -t dev --auto-approve   # once only
databricks bundle deploy -t dev                    # creates scope swift-poc + job, updates swift-hello
databricks secrets put-secret swift-poc-guhan demo-key --string-value "synthetic-$(date +%s)" -p swift-poc
```

**Expect**: validate shows no errors; bind reports `swift-hello` bound; deploy finishes with no new
app created. If deploy reports the secret key missing, run `put-secret` and deploy again.
If scope creation is refused (admin-only workspace), record it in `evidence/OUTCOME.md` and follow
research R5 fallback.

## 3. Start the app and run the job

Routine deploy (after one-time bind + secret) is a single command — `scripts/deploy.sh`
(build → validate → deploy → start if stopped → run app). Equivalent manual steps:

```bash
databricks apps start swift-hello -p swift-poc     # only if compute is STOPPED
databricks bundle run swift_release_app -t dev     # deploys source + starts app
databricks bundle run poc1_secret_check -t dev     # repeat 3x for SC-004
```

**Expect**: app status `RUNNING`; each job run `SUCCESS` with output `SECRET_READ=OK`.

## 4. Verify (scripted)

```bash
uv run scripts/verify_poc1.py --profile swift-poc
```

**Expect**: V1–V8 PASS; `evidence/verify-<UTC>.json|md` written; exit code 0.

## 5. Two-user manual check (SC-002)

1. User A opens https://swift-hello-7405614359250134.14.azure.databricksapps.com → sees own name,
   email, groups and "Secret available: yes". Screenshot → `evidence/user-a.png` (mask email).
2. User B does the same → `evidence/user-b.png`.
3. Each compares groups with their workspace profile (Settings → Identity) — 100% match.

## 6. Redeploy check (FR-005, SC-008)

```bash
databricks bundle deploy -t dev && databricks bundle run swift_release_app -t dev
uv run scripts/verify_poc1.py
```

Second team member repeats sections 1–4 from a fresh clone (skipping the bind, which is stored in
workspace bundle state).

## 7. Teardown (always, end of session)

```bash
# Between sessions (keep app + URL):
databricks apps stop swift-hello -p swift-poc
# At POC close only (removes app swift-hello, job and scope):
# databricks bundle destroy -t dev --auto-approve

uv run scripts/verify_poc1.py --teardown-check
```

**Expect**: T1–T2 PASS; evidence written.

## 8. Record outcome

Write `evidence/OUTCOME.md`: PASS / FAIL / PARTIAL, findings (e.g. actual Python runtime, scope
creation rights, user scope needed for groups), fallback if FAIL (hybrid hosting on Azure per tracker),
then update the tracker "Status - Guhan / Darshan" and "Result / evidence" columns.
