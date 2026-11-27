# Contract: Verification Script `scripts/verify_poc1.py`

## Invocation

```bash
uv run scripts/verify_poc1.py [--profile swift-poc] [--app swift-hello] \
  [--job poc1_secret_check] [--scope swift-poc] [--key demo-key] \
  [--evidence-dir specs/001-databricks-app-baseline/evidence] [--teardown-check]
```

## Checks (mode `verify`, default)

| ID | Check | Pass rule | Traces |
|---|---|---|---|
| V1 | App deployment state | latest deployment `SUCCEEDED`, `app_status.state == RUNNING` | FR-003, SC-001 |
| V2 | No duplicate app | exactly 1 app whose name starts with `swift-hello` | FR-004, SC-006 |
| V3 | Health | `GET /api/health` → 200, `status == ok`; records `python_version` | FR-011, R8 |
| V4 | Who am I | `GET /api/me` → 200; `email` equals the profile's current user; `groups_status == ok`; groups equal SDK `current_user.me()` groups for the engineer | FR-008/009, SC-002 (user A) |
| V5 | Latency | `/api/me` round-trip < 5000 ms | SC-003 |
| V6 | Secret status | `GET /api/secret-status` → `available == true`; body has no extra fields | FR-014 |
| V7 | Job runs | last 3 runs of the job `SUCCESS`, output contains `SECRET_READ=OK` | FR-013, SC-004 |
| V8 | Leak scan | 0 occurrences of the secret value in job run outputs + `apps logs` output | SC-005 |

## Checks (mode `--teardown-check`)

| ID | Check | Pass rule | Traces |
|---|---|---|---|
| T1 | App compute | compute state `STOPPED`, or app not found | FR-018, SC-007 |
| T2 | Job runs | no runs in `PENDING`/`RUNNING` | SC-007 |

## Outputs

- `evidence/verify-<YYYYMMDDTHHMMSSZ>.json` — schema `EvidenceRecord` (see data-model.md).
- `evidence/verify-<YYYYMMDDTHHMMSSZ>.md` — table of check, result, detail.
- Exit code `0` if all checks PASS, `1` if any FAIL, `2` on configuration/auth error.
- The secret value is never written to stdout, files, or exceptions.
