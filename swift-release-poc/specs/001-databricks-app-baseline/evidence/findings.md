# POC 1 findings

## F-01 Default user API scopes cannot be declared (2026-11-27)

- **Observed**: `bundle deploy` with `user_api_scopes: [iam.current-user:read]` failed:
  `The specified scope iam.current-user:read is not a valid scope (400 INVALID_PARAMETER_VALUE)`.
- **Context**: before any deploy, `apps get swift-hello` already showed
  `effective_user_api_scopes: [iam.access-control:read, iam.current-user:read]`.
- **Interpretation**: these two scopes are platform defaults present on every app and are not
  user-settable, so research R4 ("narrow to iam.current-user:read only") cannot be applied; the
  least privilege achievable is the platform default pair.
- **Action**: removed `user_api_scopes` from `resources/app.yml`; whether the forwarded user
  token is available with defaults only is checked by V4 (`groups_status`).
- **Traces**: AD-14, OD-02, NFR-028; constitution Principle V.

## F-02 Databricks Apps Python runtime is 3.11 (2026-11-27)

- **Observed**: `/api/health` on the deployed app reports `python_version=3.11.18`.
- **Impact**: AD-03 specifies Python 3.12. Code targets `>=3.11` (research R8) and runs fine.
- **Action for the real build**: record as an open decision against AD-03 (accept the platform
  runtime or confirm a 3.12 runtime option with Databricks).

## F-03 User token forwarded with default scopes only (2026-11-27)

- **Observed**: with no `user_api_scopes` declared, `/api/me` returned `groups_status=ok` and the
  signed-in user's groups (V4 PASS), so `X-Forwarded-Access-Token` is present with the default
  `iam.current-user:read` + `iam.access-control:read` scopes.
- **Impact**: T030 (adding `iam.access-control:read`) not needed. Positive evidence for OD-02
  (user-token pass-through); data scopes (e.g. SQL) are a POC 3 question.

## F-04 CLI OAuth (U2M) token accepted as bearer by the app URL (2026-11-27)

- **Observed**: `verify_poc1.py` called `/api/health` and `/api/me` with the `swift-poc` profile's
  OAuth token and the app proxy accepted it, forwarding the engineer's identity.
- **Impact**: automated smoke tests against the app are possible without a browser (useful for
  CI smoke tests per AD-26).

## F-05 Secret scope name `swift-poc` already taken by another principal (2026-11-30)

- **Observed**: `databricks secrets list-scopes` showed an existing `swift-poc` scope; the engineer
  has no rights on it (`secrets/list` and `ruleSets/get` both denied). Secret scope names are
  workspace-global, so the bundle could not create it and `put-secret` would be refused.
- **Impact**: non-admin engineers *can* create their own scopes (probe scope created + deleted),
  but names collide across the team.
- **Action**: scope name is a bundle variable `secret_scope`, default `swift-poc-guhan`
  (`databricks.yml`; names also in `src/backend/app.yaml` env and `verify_poc1.py --scope`).
  Real build: agree a scope naming convention per environment/owner (e.g. `<app>-<env>`).

## F-06 Bundle-managed secret scope ACL removes the app SP's READ grant (2026-11-30)

- **Observed**: after adding the app `secret` resource the platform granted the app service
  principal READ on the scope; the next `bundle deploy` reported
  `Updated secret_scopes.swift_poc.permissions` and the ACL was left with only the deployer's
  MANAGE. The app still showed the secret (env loaded at start) but would lose it on restart.
- **Also**: `${resources.apps.swift_release_app.service_principal_client_id}` is not resolved in
  the scope `permissions` (deploy failed: "User or Group ${...} does not exist").
- **Action**: `resources/secret_scope.yml` declares both ACLs explicitly (deployer MANAGE, app SP
  READ via variable `app_sp_client_id`, pinned to the swift-hello SP client id). Second deploy
  shows 0 changes (no drift) and a fresh app deployment passes V6.
- **Real build**: always declare scope permissions in the bundle when an app uses the scope; the
  app SP id must be provided per environment (variable) until interpolation works.

## F-07 Serverless Python task treats `sys.exit(0)` as failure (2026-11-30)

- **Observed**: the job printed `SECRET_READ=OK` but runs ended `INTERNAL_ERROR`
  (`SystemExit: 0`): serverless runs the `spark_python_task` file inside an IPython kernel.
- **Action**: `src/jobs/poc1_secret_check.py` exits only on failure (`run_as_script`);
  3/3 runs then SUCCESS (V7). Real build: job entry points must not call `sys.exit(0)`.

## F-08 `databricks apps logs --tail-lines 0` does not return (2026-11-30)

- **Observed**: CLI v1.16.1 hung > 120 s; `--tail-lines 1000` returns in ~4 s.
- **Action**: V8 leak scan reads the last 1000 app log lines. One verify run
  (`verify-20261130T101909Z`) FAILED on this timeout before the fix; kept as evidence.
