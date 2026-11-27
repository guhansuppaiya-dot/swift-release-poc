# Implementation Plan: POC 1 – Databricks Apps Deployment Baseline

**Branch**: `001-databricks-app-baseline` | **Date**: 2026-11-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-databricks-app-baseline/spec.md`

## Summary

Prove that Swift Release can be hosted on Databricks Apps (AD-01) with the chosen stack
(AD-03 FastAPI back end, AD-04 React SPA front end), deployed only from code. One Databricks
Asset Bundle manages: the **existing** app `swift-hello` (bound, not recreated), a serverless
job `poc1_secret_check`, and secret scope `swift-poc`. The FastAPI back end serves the prebuilt
React SPA plus three endpoints (`/api/health`, `/api/me`, `/api/secret-status`). User identity
comes from platform-forwarded headers; groups are read with the user's own forwarded token via
the Databricks SDK, never the app's service principal. A Python verification script checks
every success criterion and writes evidence; teardown is stop (between sessions) or destroy
(POC close). Details: [research.md](./research.md).

## Technical Context

**Language/Version**: Python ≥3.11 (local dev 3.12; Databricks Apps managed runtime — see R8);
TypeScript 5.x, React 19, Node 20 (build only)

**Primary Dependencies**: Back end: FastAPI, Pydantic v2, uvicorn, databricks-sdk. Front end:
Vite, React 19, Tailwind CSS v4 (`@tailwindcss/vite`), TanStack Query. Script: databricks-sdk,
httpx. Tooling: uv, Databricks CLI v1.16.1 (bundles)

**Storage**: N/A (no database; secret in Databricks secret scope)

**Testing**: pytest + pytest-cov (≥80% gate), FastAPI TestClient; Vitest + Testing Library;
scripted verification `scripts/verify_poc1.py`

**Target Platform**: Databricks Apps (Azure eastus sandbox workspace 7405614359250134),
serverless job compute

**Project Type**: Web application (SPA + API in one deployable app) + one batch job + deployment bundle

**Performance Goals**: Identity visible < 5 s after page open (SC-003); deploy-to-running < 15 min (SC-001)

**Constraints**: No secret value in repo/logs/responses (SC-005); no second app (SC-006); app
compute stopped after each session (SC-007); synthetic data only; non-admin user

**Scale/Scope**: 2 test users, 1 page, 3 endpoints, 1 job, 1 secret

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Pre-research | Post-design |
|---|---|---|---|
| I. Prove-or-Disprove | Tracker POC #1 + ADR/NFR IDs traced; PASS/FAIL criteria; evidence folder | ✅ spec traces AD-01/03/04/10/13/27, NFR-007/009/015/028, OD-11 | ✅ verify-cli V1–V8/T1–T2 map to SC/FR; `evidence/OUTCOME.md` |
| II. Synthetic Data Only | No ELC data; SAP mock | ✅ dummy secret only; no SAP | ✅ |
| III. Cost Discipline | Teardown task + verified | ✅ FR-018, SC-007 | ✅ stop/destroy + `--teardown-check`; serverless job |
| IV. Infrastructure as Code | Bundle + CLI v1.16+, existing resources bound | ✅ | ✅ app bound (R1), scope in bundle (R5); only the secret **value** is set by CLI (by design, not click-ops) |
| V. Security by Default | Entra sign-in, least privilege, secrets in scope never logged, per-user auth | ✅ | ✅ user token for groups (R3); scopes narrowed to `iam.current-user:read` (R4); leak scan V8. ⚠ job runs as deploying user, not SP (see Complexity) |
| VI. Verifiable | ≥80% backend coverage, scripted verification | ✅ | ✅ R9, R10 |
| VII. Simplicity | Minimum to prove hypothesis | ✅ | ✅ no router/shadcn/DB (R11) |

**ADR conflicts flagged (Governance rule)**:

- **AD-03 (Python 3.12)**: Databricks Apps runs its own managed Python runtime, which may be
  3.11. Code targets `>=3.11`; actual runtime recorded in evidence via `/api/health`. If AD-03's
  3.12 is mandatory, this becomes an open decision for the real build.
- **AD-04 (React + TypeScript with AG Grid)**: AG Grid not used in POC 1 (no grids); deferred to POC 8.
- No conflict with AD-01, AD-10, AD-13, AD-27.

**Gate result**: PASS (deviations justified below).

## Project Structure

### Documentation (this feature)

```text
specs/001-databricks-app-baseline/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output (run + validation guide)
├── contracts/
│   ├── openapi.yaml         # App API contract
│   ├── bundle-resources.md  # Bundle resource names/keys/permissions + command contract
│   └── verify-cli.md        # Verification script checks and outputs
├── checklists/
│   └── requirements.md
├── evidence/            # Created during implementation/verification (verify-*.json|md, screenshots, OUTCOME.md)
└── tasks.md             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root = `swift-release-poc/`)

```text
databricks.yml                     # bundle root, target dev (R2), sync.include static/
resources/
├── app.yml                        # swift_release_app → swift-hello, user_api_scopes, secret resource
├── job.yml                        # poc1_secret_check (serverless)
└── secret_scope.yml               # swift_poc → swift-poc
src/
├── backend/                       # = app source_code_path (uploaded to Databricks Apps)
│   ├── app.yaml                   # uvicorn command, DEMO_SECRET valueFrom demo-secret
│   ├── pyproject.toml             # uv project (deps + dev deps)
│   ├── requirements.txt           # generated by `uv export` (installed by Apps runtime)
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                # FastAPI app, /api router, static SPA mount + fallback
│   │   ├── identity.py            # header parsing + user-token SDK lookup (no SP fallback)
│   │   ├── secrets_status.py      # DEMO_SECRET availability only
│   │   └── models.py              # Pydantic: HealthStatus, UserIdentity, SecretStatus
│   ├── static/                    # Vite build output (git-ignored, synced via sync.include)
│   └── tests/
│       ├── test_health.py
│       ├── test_me.py
│       └── test_secret_status.py
├── frontend/
│   ├── package.json
│   ├── vite.config.ts             # outDir ../backend/static, dev proxy /api → :8000
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx                # identity card + secret indicator (TanStack Query)
│       ├── api.ts                 # typed fetchers for /api/*
│       └── App.test.tsx
└── jobs/
    └── poc1_secret_check.py       # reads secret, prints SECRET_READ=OK|FAILED only
scripts/
├── build.sh                       # frontend build + requirements.txt export
├── deploy.sh                      # single deploy step (FR-003, SC-001)
├── teardown.sh                    # stop | destroy + teardown check
├── verify_poc1.py                 # V1–V8, T1–T2 → evidence/
└── tests/test_verify_poc1.py      # leak-scan + report formatting unit tests
pyproject.toml                     # root uv project for scripts/ (databricks-sdk, httpx, pytest)
.gitignore                         # node_modules, dist, src/backend/static, .venv, .databricks
```

**Structure Decision**: Single deployable web app (Option "web application") with front end and
back end under `src/`, plus `src/jobs/` for the bundle job and `scripts/` for verification. The
back-end folder is the app's `source_code_path`, so only it (plus the built `static/`) is uploaded
to the app; front-end sources and scripts are not shipped to the app runtime.

## Implementation Sequence (for /speckit-tasks)

1. Setup: `.gitignore`, uv projects, Vite scaffold, bundle skeleton → `bundle validate` passes.
2. Back end (tests first): models → `/api/health` → `/api/me` (401 path, groups ok/unavailable,
   never SP) → `/api/secret-status` → static SPA mount. Coverage ≥ 80%.
3. Front end: identity card, groups list, secret indicator, loading/error states; build into `static/`.
4. Job: `poc1_secret_check.py` with missing/denied/empty handling.
5. Bundle: app/job/scope resources; bind; deploy; put secret; run app; run job ×3.
6. Verification script + its unit tests; run; write evidence.
7. Two-user manual check; redeploy check; teardown + `--teardown-check`; `OUTCOME.md`; tracker update.

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Non-admin cannot create secret scope | US3 blocked | Admin creates scope; remove from bundle; PARTIAL (R5) |
| `iam.current-user:read` alone does not return groups | SC-002 | Add `iam.access-control:read`, redeploy, record finding (R4) |
| Apps Python runtime ≠ 3.12 | AD-03 deviation | `>=3.11` code; record runtime (R8) |
| Bundle bind of apps unsupported/fails | SC-006 | Stop; do not deploy (would create duplicate); try `apps import`; record |
| App OAuth bearer from CLI profile rejected by app URL | V3–V6 automation | Fall back to manual browser checks for V3–V6; record |
| `bundle destroy` deletes `swift-hello` and its URL | Later POCs need new app | Use stop between sessions; destroy only at POC close (R12) |
| User scope change requires re-consent | Users see consent prompt | Expected; note in evidence |

## Complexity Tracking

| Deviation | Why Needed | Simpler / Stricter Alternative Rejected Because |
|---|---|---|
| Job runs as deploying user, not a dedicated service principal (Principle V) | Non-admin cannot grant Service Principal User role reliably | `run_as` app SP requires admin role assignment; revisit in POC 4 (outbox job) |
| Secret value set by CLI, not bundle (Principle IV) | Bundles manage scopes, not secret values; values must stay out of git | Putting the value in bundle variables would risk committing it |
| TanStack Router and shadcn/ui omitted (Stack) | One page, no navigation or complex components | Adding them proves nothing for POC 1 (Principle VII) |
| Python `>=3.11` instead of 3.12-only (AD-03) | Apps managed runtime version | 3.12-only syntax could fail at app start |
| `iam.access-control:read` dropped from plan input | Least privilege (Principle V overrides plan input) | Re-added only if verification proves it is required |
