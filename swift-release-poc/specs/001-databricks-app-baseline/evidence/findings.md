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
