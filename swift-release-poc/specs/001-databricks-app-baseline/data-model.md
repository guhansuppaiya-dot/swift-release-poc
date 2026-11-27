# Data Model: POC 1 – Databricks Apps Deployment Baseline

No database is used in POC 1 (Lakebase is out of scope). The entities below are in-memory /
API response shapes and deployment-configuration objects. Field names match the API contract in
[`contracts/openapi.yaml`](./contracts/openapi.yaml).

## UserIdentity (API response of `GET /api/me`)

| Field | Type | Source | Rules |
|---|---|---|---|
| `display_name` | string | `X-Forwarded-Preferred-Username`, else SDK `me().display_name`, else email | Non-empty |
| `email` | string | `X-Forwarded-Email` | Required; missing header → 401 (FR-010) |
| `user_id` | string \| null | `X-Forwarded-User` | Opaque platform id; may be null |
| `groups` | string[] | SDK `current_user.me().groups[].display` using the **user** token | Sorted, de-duplicated; never truncated (edge case: 50+ groups) |
| `groups_status` | enum `ok` \| `unavailable` | Derived | `unavailable` when user token missing or lookup fails; page still shows name/email |
| `identity_source` | const `forwarded-user` | Fixed | Proves it is not the app SP (FR-009) |

**Validation**: the app MUST NOT fall back to the service principal's identity under any condition.

## HealthStatus (`GET /api/health`)

| Field | Type | Rules |
|---|---|---|
| `status` | const `ok` | |
| `app_name` | string | From env `DATABRICKS_APP_NAME` if present |
| `python_version` | string | Runtime evidence for AD-03 (R8) |
| `time_utc` | string (ISO-8601, UTC) | AD-24 |

No user data, no secret data (FR-011).

## SecretStatus (`GET /api/secret-status`)

| Field | Type | Rules |
|---|---|---|
| `available` | boolean | `true` iff env `DEMO_SECRET` is set and non-empty |
| `scope` | const `swift-poc` | Name only |
| `key` | const `demo-key` | Name only |

**Never** contains the value, its length, prefix, or hash (FR-014, SC-005).

## JobRunResult (job stdout + run state)

| Field | Type | Rules |
|---|---|---|
| run state | `SUCCESS` \| `FAILED` | From Jobs API |
| stdout line | `SECRET_READ=OK` or `SECRET_READ=FAILED reason=<missing\|denied\|empty>` | No value, no hash |

State transitions: `PENDING → RUNNING → TERMINATED(SUCCESS|FAILED)`.

## DeploymentDefinition (bundle configuration)

| Resource key | Type | Workspace name | Notes |
|---|---|---|---|
| `swift_release_app` | app | `swift-hello` | Bound to existing app (R1); `user_api_scopes`; secret resource `demo-secret` |
| `poc1_secret_check` | job | `poc1_secret_check` | Serverless Python task (R6) |
| `swift_poc` | secret_scope | `swift-poc` | Value put out-of-band (R5) |

App lifecycle (as observed via `apps get`):

```text
compute: STOPPED ⇄ ACTIVE        (apps start / apps stop)
app_status: UNAVAILABLE → DEPLOYING → RUNNING   (bundle run swift_release_app)
            RUNNING → CRASHED (start failure) → RUNNING (fixed redeploy)
destroy: any → (absent)
```

## EvidenceRecord (`evidence/verify-<UTC>.json`)

| Field | Type | Notes |
|---|---|---|
| `run_at_utc` | string | |
| `mode` | `verify` \| `teardown-check` | |
| `checks[]` | `{id, description, result: PASS\|FAIL\|SKIP, detail}` | ids map to SC-xxx / FR-xxx |
| `timings` | `{me_ms}` | SC-003 |
| `secret_leak_matches` | integer | Must be 0 (SC-005); value never stored |
| `outcome` | `PASS` \| `FAIL` \| `PARTIAL` | Overall |

Manual evidence: `evidence/user-a.png`, `evidence/user-b.png` (emails partially masked) and
`evidence/OUTCOME.md` (final outcome, fallback, tracker update) — FR-017, FR-019.
