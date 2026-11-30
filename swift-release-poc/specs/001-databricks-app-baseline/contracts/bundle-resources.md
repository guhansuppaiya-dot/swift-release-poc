# Contract: Deployment Definition (Databricks Asset Bundle)

The shape the bundle MUST have. Exact YAML is written during implementation; this fixes names,
keys and permissions that the verification script and quickstart depend on.

## `databricks.yml` (repo: `swift-release-poc/`)

| Setting | Value |
|---|---|
| `bundle.name` | `swift-release-poc` |
| `include` | `resources/*.yml` |
| `sync.include` | `src/backend/static/**` (git-ignored frontend build output, R7) |
| `variables.secret_scope` | default `swift-poc-guhan` (F-05: `swift-poc` taken) |
| `variables.app_sp_client_id` | swift-hello app SP client id (F-06) |
| `sync.exclude` | `specs/**`, `docs/**` |
| `targets.dev.default` | `true` |
| `targets.dev.mode` | *not set* (no name prefixes, R2) |
| `targets.dev.workspace.host` | `https://adb-7405614359250134.14.azuredatabricks.net` |
| `targets.dev.workspace.profile` | `swift-poc` |
| `targets.dev.workspace.root_path` | `/Workspace/Users/${workspace.current_user.userName}/.bundle/${bundle.name}/${bundle.target}` |

## `resources/app.yml`

| Key | Value |
|---|---|
| resource key | `swift_release_app` |
| `name` | `swift-hello` (bound, R1) |
| `description` | `Swift Release POC 1 – deployment baseline` |
| `source_code_path` | `../src/backend` |
| `user_api_scopes` | *not set* — platform defaults `iam.current-user:read` + `iam.access-control:read` apply and cannot be declared (evidence/findings.md F-01) |
| `resources[0]` | `name: demo-secret`, `secret: {scope: ${resources.secret_scopes.swift_poc.name}, key: demo-key, permission: READ}` |
| `permissions` | `CAN_USE` for the second test user (Darshan) or group `elc-group` |

## `src/backend/app.yaml` (runtime config)

| Key | Value |
|---|---|
| `command` | `["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]` |
| `env` | `DEMO_SECRET` ← `valueFrom: demo-secret`; `DEMO_SECRET_SCOPE`, `DEMO_SECRET_KEY` (names only) |

## `resources/job.yml`

| Key | Value |
|---|---|
| resource key | `poc1_secret_check` |
| `name` | `poc1_secret_check` |
| task | `secret_check`, `spark_python_task.python_file: ../src/jobs/poc1_secret_check.py`, parameters `["--scope",<scope name>,"--key","demo-key"]`; script exits only on failure (F-07) |
| compute | serverless (`environments: [{environment_key: default, spec: {client: "2"}}]`) |
| `max_concurrent_runs` | `1` |
| schedule | none (manual / `bundle run` only) |

## `resources/secret_scope.yml`

| Key | Value |
|---|---|
| resource key | `swift_poc` |
| `name` | `${var.secret_scope}` (`swift-poc-guhan`) |
| `backend_type` | `DATABRICKS` |
| `permissions` | deployer `MANAGE`, app SP (`${var.app_sp_client_id}`) `READ` — required, F-06 |
| secret value | **not in bundle**; `databricks secrets put-secret swift-poc-guhan demo-key` |

## Command contract

| Step | Command (`-p swift-poc` implied via target profile) |
|---|---|
| validate | `databricks bundle validate -t dev` |
| bind (once) | `databricks bundle deployment bind swift_release_app swift-hello -t dev --auto-approve` |
| deploy | `databricks bundle deploy -t dev` |
| run app | `databricks bundle run swift_release_app -t dev` |
| routine deploy (1 step, SC-001) | `scripts/deploy.sh` = build → validate → deploy → start if STOPPED → run app |
| run job | `databricks bundle run poc1_secret_check -t dev` |
| stop | `databricks apps stop swift-hello -p swift-poc` |
| destroy | `databricks bundle destroy -t dev --auto-approve` |
