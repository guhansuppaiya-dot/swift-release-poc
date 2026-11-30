# POC 1 Runbook – Databricks Apps deployment baseline

Exact commands to deploy, verify and tear down POC 1 (FR-006). Expected outcomes for each step:
[quickstart.md](./quickstart.md). All commands run from the repo folder `swift-release-poc/`.

> Naming: `swift-poc` is the CLI **profile**; the **secret scope** is `swift-poc-guhan` (bundle
> variable `secret_scope`; `swift-poc` was already taken, findings F-05) and `swift_poc` is its
> bundle **resource key**. `swift-hello` is the **app name**; `swift_release_app` is
> its bundle **resource key**.

## 0. Prerequisites

```bash
databricks --version                       # v1.16+; an old v0.18 must not shadow it on PATH
databricks auth login -p swift-poc --host https://adb-7405614359250134.14.azuredatabricks.net   # once
databricks current-user me -p swift-poc
node --version && uv --version             # Node 20+, uv
```

## 1. One-time setup (already done on 2026-11-27 – skip on a fresh clone)

```bash
# Bind the existing app into the bundle (stored in workspace bundle state, survives clean clones)
databricks bundle deployment bind swift_release_app swift-hello -t dev --auto-approve
```

From User Story 3 on, also set the secret value once (never commit it):

```bash
databricks secrets put-secret swift-poc-guhan demo-key --string-value "synthetic-$(date +%s)" -p swift-poc
```

## 2. Deploy (single step, SC-001)

```bash
scripts/deploy.sh      # build -> bundle validate -> bundle deploy -> start compute if STOPPED -> bundle run app
```

App URL: https://swift-hello-7405614359250134.14.azure.databricksapps.com

## 3. Verify

```bash
uv run scripts/verify_poc1.py --profile swift-poc          # V1–V8, writes evidence/verify-<UTC>.json|md
```

Then the two-user manual check (quickstart §5): each user opens the URL, screenshots the page with
the email partially masked into `evidence/user-a.png` / `user-b.png`, and notes seconds to identity.

## 4. Teardown (end of EVERY session)

```bash
scripts/teardown.sh stop       # stop compute, keep app + URL; runs --teardown-check
# POC close only – deletes swift-hello, its URL and service principal, the job and the scope:
# scripts/teardown.sh destroy
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| `iam.current-user:read is not a valid scope` | Do not declare default scopes in `user_api_scopes` (evidence/findings.md F-01) |
| `Pattern src/backend/static/** does not match any files` | Run `scripts/build.sh` (deploy.sh does this) |
| App page says the app is not running | Compute is stopped: rerun `scripts/deploy.sh` or `databricks apps start swift-hello -p swift-poc` |
| `/api/me` shows "groups could not be loaded" | Check app logs: `databricks apps logs swift-hello -p swift-poc` |
| Second user gets a permission page | Add them to `elc-group` or add a `user_name` CAN_USE entry in `resources/app.yml`, redeploy |
