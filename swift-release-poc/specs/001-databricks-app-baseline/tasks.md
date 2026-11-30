---

description: "Task list for POC 1 – Databricks Apps Deployment Baseline"
---

# Tasks: POC 1 – Databricks Apps Deployment Baseline

**Input**: Design documents from `specs/001-databricks-app-baseline/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. Constitution Principle VI requires ≥80% backend coverage and a scripted
verification (research R9, R10). Write tests first and confirm they fail before implementing.

**Organization**: Tasks are grouped by user story (spec.md) so each can be implemented and checked
on its own. All paths are relative to the repository root `swift-release-poc/`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: US1 identity, US2 code-only deploy, US3 secret + job, US4 teardown

## Path Conventions

Web app per plan.md: `src/backend/` (app source, uploaded to Databricks Apps), `src/frontend/`
(Vite SPA, built into `src/backend/static/`), `src/jobs/`, `resources/`, `scripts/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and tooling

- [X] T001 Create directory layout from plan.md (`resources/`, `src/backend/app/`, `src/backend/tests/`, `src/frontend/src/`, `src/jobs/`, `scripts/tests/`, `specs/001-databricks-app-baseline/evidence/` with `.gitkeep`) and `.gitignore` at repo root ignoring `node_modules/`, `src/frontend/dist/`, `src/backend/static/`, `.venv/`, `.databricks/`, `__pycache__/`, `.coverage`, `*.env`; confirm the GitHub repo is private before committing evidence
- [X] T002 [P] Initialize uv project in `src/backend/pyproject.toml` (`requires-python = ">=3.11"`, deps: fastapi, uvicorn, pydantic>=2, databricks-sdk; dev deps: pytest, pytest-cov, httpx, ruff) with pytest config `--cov=app --cov-fail-under=80` (research R8, R10)
- [X] T003 [P] Initialize root uv project in `pyproject.toml` for verification tooling (deps: databricks-sdk, httpx; dev: pytest, ruff) with `[tool.pytest.ini_options] testpaths = ["scripts/tests"]`
- [X] T004 [P] Scaffold Vite React 19 + TypeScript app in `src/frontend/` (`package.json`, `tsconfig.json`, `index.html`, `src/main.tsx`) with deps `@tanstack/react-query`, `tailwindcss` v4, `@tailwindcss/vite`; dev deps `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`; scripts `dev`, `build`, `test` (research R11: no router, no shadcn)
- [X] T005 [P] Configure `src/frontend/vite.config.ts`: React + Tailwind plugins, `build.outDir: "../backend/static"`, `build.emptyOutDir: true`, dev server proxy `/api` → `http://localhost:8000`, Vitest `environment: "jsdom"` (research R7)
- [X] T006 [P] Configure ruff (lint + format) in `src/backend/pyproject.toml` and `pyproject.toml`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Bundle skeleton, app skeleton and verification framework that every story uses

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T007 Create `databricks.yml` per `contracts/bundle-resources.md` (bundle name `swift-release-poc`, `include: resources/*.yml`, `sync.include: [src/backend/static/**]`, target `dev` default with host, profile `swift-poc`, explicit `root_path`, **no** `mode: development` — research R2)
- [X] T008 [P] Create `resources/app.yml` with resource key `swift_release_app`, `name: swift-hello`, description, `source_code_path: ../src/backend`, `user_api_scopes: [iam.current-user:read]` (research R4); secret resource and permissions are added in US3/US1
- [X] T009 [P] Create `src/backend/app.yaml` with `command: ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]` (research R8)
- [X] T010 Create Pydantic response models `HealthStatus`, `UserIdentity`, `SecretStatus`, `ErrorResponse` in `src/backend/app/models.py` matching `contracts/openapi.yaml` and data-model.md fields `HealthStatus.status`, `HealthStatus.app_name`, `HealthStatus.python_version`, `HealthStatus.time_utc`, `UserIdentity.display_name`, `UserIdentity.email`, `UserIdentity.user_id`, `UserIdentity.groups`, `UserIdentity.groups_status`, `UserIdentity.identity_source`, `SecretStatus.available`, `SecretStatus.scope`, `SecretStatus.key` (SecretStatus forbids extra fields)
- [X] T011 Write failing test `src/backend/tests/test_health.py`: `GET /api/health` returns 200 with data-model.md `HealthStatus.status` = `ok`, `HealthStatus.python_version` non-empty, `HealthStatus.time_utc` ISO-8601 UTC, and no user or secret fields (FR-011)
- [X] T012 Implement FastAPI app in `src/backend/app/main.py`: `/api` router with `/api/health` (data-model.md `HealthStatus.app_name` from env `DATABRICKS_APP_NAME`), static mount of `static/` with SPA fallback to `index.html` for non-`/api` paths, and 404 JSON for unknown `/api/*`; makes T011 pass
- [X] T013 [P] Write test `src/backend/tests/test_spa.py`: when `static/index.html` exists (temp dir fixture), `GET /` and `GET /any/path` return the HTML; `GET /api/unknown` returns 404 JSON
- [X] T014 Create verification framework `scripts/verify_poc1.py` per `contracts/verify-cli.md`: argparse options, SDK `WorkspaceClient(profile=...)`, check registry (id, description, function → PASS/FAIL/SKIP + detail), OAuth bearer token from the profile for app HTTP calls, evidence writer producing `evidence/verify-<YYYYMMDDTHHMMSSZ>.json` and `.md` with data-model.md fields `EvidenceRecord.run_at_utc`, `EvidenceRecord.mode`, `EvidenceRecord.checks`, `EvidenceRecord.timings`, `EvidenceRecord.secret_leak_matches`, `EvidenceRecord.outcome`; mask emails in all evidence output (keep first character and domain, e.g. `g***@tigeranalytics.com`) and never write tokens; exit codes 0/1/2
- [X] T015 [P] Write `scripts/tests/test_verify_poc1.py` for the framework: outcome aggregation (any FAIL → FAIL; else any SKIP → PARTIAL; else PASS), evidence file naming and JSON shape, exit codes
- [X] T016 Run `databricks bundle validate -t dev` and fix errors until it passes (no deploy yet)

**Checkpoint**: Backend runs locally (`uv run uvicorn app.main:app` in `src/backend`), tests pass, bundle validates

---

## Phase 3: User Story 1 – Signed-in user sees their identity (Priority: P1) 🎯 MVP

**Goal**: Home page shows display name, email and all groups of the signed-in user, from the platform-forwarded identity (never the app service principal)

**Independent Test**: Locally with injected `X-Forwarded-*` headers via tests / `databricks apps run-local`; on the platform by user A and user B opening the app URL (quickstart §5)

### Tests for User Story 1 ⚠️ (write first, must fail)

- [X] T017 [P] [US1] Write `src/backend/tests/test_me.py` covering: missing `X-Forwarded-Email` → 401 `ErrorResponse`; headers + user token → data-model.md `UserIdentity.groups` sorted and de-duplicated, `UserIdentity.groups_status` = `ok`, `UserIdentity.identity_source` = `forwarded-user`; display-name fallback order per data-model.md `UserIdentity.display_name`; no token → `groups_status` = `unavailable` with name/email present; SDK error → `unavailable`; 60 groups → all returned; `DATABRICKS_HOST` without scheme is normalised to `https://<host>`; SDK client is built only from the forwarded token (assert service-principal env vars `DATABRICKS_CLIENT_ID/SECRET` set in the test env are not used)
- [X] T018 [P] [US1] Write `src/frontend/src/App.test.tsx` for the identity card: loading state, success (name, email, groups list), `groups_status: unavailable` message ("groups could not be loaded"), 401/error state

### Implementation for User Story 1

- [X] T019 [US1] Implement `src/backend/app/identity.py`: parse `X-Forwarded-Email`, `X-Forwarded-Preferred-Username`, `X-Forwarded-User`, `X-Forwarded-Access-Token`; look up groups with `WorkspaceClient(config=Config(host=<DATABRICKS_HOST, prefixed with "https://" if it has no scheme>, token=<user token>, auth_type="pat"))` → `current_user.me().groups[].display`; build data-model.md `UserIdentity` (`email`, `user_id`, `display_name`, `groups`, `groups_status`, `identity_source`); never fall back to SP identity; log only email domain + group count, never tokens (research R3)
- [X] T020 [US1] Add `GET /api/me` to `src/backend/app/main.py` using `identity.py`; returns 401 `{"detail": "No forwarded user identity"}` when email header missing (FR-010); makes T017 pass
- [X] T021 [P] [US1] Implement typed fetchers `getMe()` and `getHealth()` in `src/frontend/src/api.ts` matching `contracts/openapi.yaml`
- [X] T022 [US1] Implement `src/frontend/src/App.tsx` with TanStack Query: identity card (display name, email, wrapped scrollable groups list, "no additional groups" when only defaults), "groups could not be loaded" notice, error state; Tailwind styling; wire `QueryClientProvider` in `src/frontend/src/main.tsx`; makes T018 pass
- [X] T023 [US1] Add `permissions` to `resources/app.yml` granting `CAN_USE` to the second test user (Darshan) or group `elc-group` (contracts/bundle-resources.md)
- [X] T024 [US1] Add checks V4 (who-am-I: `/api/me` email equals profile user, `groups_status` ok, groups equal SDK `current_user.me()` groups) and V5 (`/api/me` < 5000 ms, recorded in data-model.md `EvidenceRecord.timings`) to `scripts/verify_poc1.py`, with unit tests for the group comparison in `scripts/tests/test_verify_poc1.py`; evidence detail shows masked email, group count and group names only
- [X] T025 [US1] Build frontend (`npm run build` in `src/frontend`) and smoke-test locally with `databricks apps run-local` (or uvicorn + curl with injected headers); confirm the page renders identity

**Checkpoint**: US1 complete locally; on-platform proof happens with the US2 deploy (V4, V5, quickstart §5)

---

## Phase 4: User Story 2 – Code-only deploy taking over `swift-hello` (Priority: P1)

**Goal**: From a clean checkout, validate → deploy → run brings `swift-hello` to RUNNING with no UI steps and no second app

**Independent Test**: Fresh clone, follow quickstart §1–§4; V1, V2, V3 PASS; app count named `swift-hello*` = 1

### Tests for User Story 2 ⚠️

- [X] T026 [P] [US2] Add checks V1 (latest deployment `SUCCEEDED`, `app_status.state == RUNNING`), V2 (exactly one app named `swift-hello*`) and V3 (`/api/health` 200, records data-model.md `HealthStatus.python_version`) to `scripts/verify_poc1.py`, with unit tests using mocked SDK responses in `scripts/tests/test_verify_poc1.py`

### Implementation for User Story 2

- [X] T027 [US2] Add `scripts/build.sh` that runs frontend `npm ci && npm run build`, then `uv export --no-hashes --no-dev > src/backend/requirements.txt` in `src/backend` (research R7, R8); commit the generated `src/backend/requirements.txt`
- [X] T027a [US2] Add `scripts/deploy.sh`: runs `scripts/build.sh`, `databricks bundle validate -t dev`, `databricks bundle deploy -t dev`, starts `swift-hello` compute if `databricks apps get swift-hello -p swift-poc` shows it STOPPED, then `databricks bundle run swift_release_app -t dev`; exits non-zero on any failure (FR-003, SC-001)
- [X] T028 [US2] Bind the existing app once: `databricks bundle deployment bind swift_release_app swift-hello -t dev --auto-approve`; save console output to `specs/001-databricks-app-baseline/evidence/bind.txt`. If bind fails, STOP (do not deploy — would create a duplicate app) and record the finding (plan Risks)
- [X] T029 [US2] Deploy and start with `scripts/deploy.sh` (after T028 bind); record elapsed time from clean checkout (SC-001) in `specs/001-databricks-app-baseline/evidence/deploy.txt`
- [X] T030 [US2] If `/api/me` returns `groups_status: unavailable` on the platform, add `iam.access-control:read` to `user_api_scopes` in `resources/app.yml`, redeploy, and record the finding in `specs/001-databricks-app-baseline/evidence/findings.md` (research R4) — N/A: groups returned with default scopes, see evidence/findings.md F-03
- [X] T031 [US2] Redeploy unchanged (`databricks bundle deploy -t dev && databricks bundle run swift_release_app -t dev`) and confirm app still RUNNING (FR-005); append result to `specs/001-databricks-app-baseline/evidence/deploy.txt`
- [X] T032 [US2] Write deployment runbook `specs/001-databricks-app-baseline/RUNBOOK.md` with exact commands (validate, bind once, build, deploy, put-secret, run app, run job, verify, stop, destroy) so a second member can repeat it (FR-006); link quickstart.md for expected outcomes

**Checkpoint**: App RUNNING at its existing URL; V1–V5 PASS; US1 two-user check can now be performed (quickstart §5)

---

## Phase 5: User Story 3 – Job and app read the secret safely (Priority: P2)

**Goal**: Serverless job and app both read `swift-poc/demo-key`; only success / yes-no is ever visible

**Independent Test**: `databricks bundle run poc1_secret_check -t dev` ×3 → SUCCESS with `SECRET_READ=OK`; `/api/secret-status` → `available: true`; V6–V8 PASS with 0 leak matches

### Tests for User Story 3 ⚠️

- [X] T033 [P] [US3] Write `src/backend/tests/test_secret_status.py`: env `DEMO_SECRET` set → data-model.md `SecretStatus.available` true; unset/empty → false; response has exactly `SecretStatus.available`, `SecretStatus.scope`, `SecretStatus.key` and the value never appears in the response body or captured logs
- [X] T034 [P] [US3] Write `src/jobs/tests/test_poc1_secret_check.py` (run with root uv project; add `src/jobs/tests` to root `testpaths`): secret present → prints data-model.md `JobRunResult` stdout line `SECRET_READ=OK`; missing/denied/empty → `SECRET_READ=FAILED reason=<missing|denied|empty>` and non-zero exit; secret value never in captured stdout/stderr
- [X] T035 [P] [US3] Add checks V6 (`/api/secret-status` available, no extra fields), V7 (last 3 job runs SUCCESS with `SECRET_READ=OK`) and V8 (leak scan of job run outputs + `databricks apps logs swift-hello` output; secret fetched via `secrets.get_secret`, base64-decoded, in memory only; records data-model.md `EvidenceRecord.secret_leak_matches`) to `scripts/verify_poc1.py`, with unit tests for the leak-scan function (match counting, value never in returned detail) in `scripts/tests/test_verify_poc1.py`

### Implementation for User Story 3

- [X] T036 [P] [US3] Implement `src/backend/app/secrets_status.py` and add `GET /api/secret-status` to `src/backend/app/main.py` (data-model.md `SecretStatus`); makes T033 pass
- [X] T037 [P] [US3] Implement `src/jobs/poc1_secret_check.py`: argparse `--scope`, `--key`; read via `WorkspaceClient().dbutils.secrets.get`; print only the `JobRunResult` line; exit 1 on failure; no value, length or hash output (research R6); makes T034 pass
- [X] T038 [P] [US3] Create `resources/secret_scope.yml` (resource key `swift_poc`, `name: swift-poc`, `backend_type: DATABRICKS`) per contracts/bundle-resources.md
- [X] T039 [US3] Create `resources/job.yml` (`poc1_secret_check`, task `secret_check`, `spark_python_task.python_file: ../src/jobs/poc1_secret_check.py`, parameters `--scope swift-poc --key demo-key`, serverless `environments` client `"2"`, `max_concurrent_runs: 1`, no schedule)
- [X] T040 [US3] Extend `resources/app.yml` with app resource `demo-secret` (`secret: {scope: ${resources.secret_scopes.swift_poc.name}, key: demo-key, permission: READ}`) and `src/backend/app.yaml` `env: [{name: DEMO_SECRET, valueFrom: demo-secret}]` (research R5)
- [X] T041 [US3] Add secret indicator ("Secret available: yes/no") to `src/frontend/src/App.tsx` using `getSecretStatus()` added in `src/frontend/src/api.ts`; extend `src/frontend/src/App.test.tsx`
- [X] T042 [US3] Deploy: `databricks bundle validate -t dev && databricks bundle deploy -t dev`; then `databricks secrets put-secret swift-poc demo-key --string-value "synthetic-$(date +%s)" -p swift-poc` (never commit the value); redeploy if the app reported the key missing; `databricks bundle run swift_release_app -t dev`. If scope creation is refused, follow research R5 fallback and record PARTIAL in `specs/001-databricks-app-baseline/evidence/findings.md`
- [X] T043 [US3] Run `databricks bundle run poc1_secret_check -t dev` three times (SC-004); save run URLs/states to `specs/001-databricks-app-baseline/evidence/job-runs.txt` (no secret value); record the job run identity (run_as) in job-runs.txt (FR-015)

**Checkpoint**: V6–V8 PASS; app shows "Secret available: yes"

---

## Phase 6: User Story 4 – Teardown so nothing keeps billing (Priority: P2)

**Goal**: Stop (between sessions) and destroy (POC close) are scripted and verified

**Independent Test**: After `apps stop`, `uv run scripts/verify_poc1.py --teardown-check` → T1, T2 PASS

### Tests for User Story 4 ⚠️

- [X] T044 [P] [US4] Add `--teardown-check` mode checks T1 (compute `STOPPED` or app not found) and T2 (no `PENDING`/`RUNNING` runs of `poc1_secret_check`); record minutes since the last stop/destroy in `EvidenceRecord.timings` (SC-007) to `scripts/verify_poc1.py`, with unit tests using mocked SDK responses in `scripts/tests/test_verify_poc1.py`

### Implementation for User Story 4

- [X] T045 [US4] Add `scripts/teardown.sh` with `stop` (`databricks apps stop swift-hello -p swift-poc`) and `destroy` (`databricks bundle destroy -t dev --auto-approve`, with an interactive confirmation warning that it deletes `swift-hello` and its URL — research R12) subcommands, each followed by `uv run scripts/verify_poc1.py --teardown-check`
- [ ] T046 [US4] Run `scripts/teardown.sh stop` at the end of each test session and keep the produced `specs/001-databricks-app-baseline/evidence/verify-*-teardown` evidence (SC-007)

**Checkpoint**: No POC 1 compute running; teardown evidence recorded

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T047 Run full verification `uv run scripts/verify_poc1.py --profile swift-poc` with the app running; all V1–V8 PASS; evidence in `specs/001-databricks-app-baseline/evidence/`
- [ ] T048 Two-user manual check (quickstart §5): user A and user B screenshots saved as `specs/001-databricks-app-baseline/evidence/user-a.png` and `user-b.png` with emails partially masked; groups compared with workspace profiles (SC-002, FR-017); note seconds from opening the URL to identity shown for each user (SC-003) and confirm no app-specific login prompt appeared (FR-007)
- [ ] T049 Second team member repeats quickstart §1–§4 from a fresh clone using `RUNBOOK.md` (SC-008); record result in `specs/001-databricks-app-baseline/evidence/repeat-deploy.txt`
- [ ] T050 [P] Confirm backend coverage ≥80% (`uv run pytest` in `src/backend`) and run ruff + `npm test -- --run`; save coverage summary to `specs/001-databricks-app-baseline/evidence/coverage.txt`
- [ ] T051 [P] Reuse the V8 leak scanner against tracked files (`git ls-files`) for the secret value, and grep for tokens (`dapi`, `eyJ`) to confirm nothing sensitive is committed (FR-012)
- [ ] T052 Write `specs/001-databricks-app-baseline/evidence/OUTCOME.md`: PASS/FAIL/PARTIAL, findings (actual Python runtime vs AD-03, user scope needed for groups, scope-creation rights, bearer-token access), fallback if FAIL (hybrid Azure hosting per tracker), traceability to AD-01/03/04/10/13/27, NFR-007/009/015/028, OD-11 (FR-019)
- [ ] T053 Update `docs/source/App POC tracker.xlsx` POC #1 "Status - Guhan" (and Darshan if done) and "Result / evidence" with the outcome and link to the evidence folder
- [ ] T054 Final teardown: `scripts/teardown.sh stop` (or `destroy` if POC 1 is closed and later POCs will create their own app) and confirm `--teardown-check` PASS

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → no dependencies
- **Foundational (Phase 2)** → depends on Setup; blocks all stories
- **US1 (Phase 3)** → depends on Foundational; local-only, no workspace changes
- **US2 (Phase 4)** → depends on Foundational; T028–T031 deploy whatever US1 code exists (deploy after US1 for the MVP demo)
- **US3 (Phase 5)** → depends on US2 (bind + first deploy done); code tasks T033–T041 can be written in parallel with US1/US2
- **US4 (Phase 6)** → T044–T045 depend only on Foundational; T046 runs after any deploy
- **Polish (Phase 7)** → depends on US1–US4

### Story dependency graph

```text
Setup → Foundational ─┬─> US1 (identity, local) ─┐
                      ├─> US2 (bind + deploy) ───┴─> on-platform US1 proof (V4/V5, two users)
                      │        └─> US3 deploy (T042–T043)
                      ├─> US3 code (T033–T041)
                      └─> US4 (T044–T045) ──> T046 after every session
                                          └─> Polish
```

### Within each story

Tests first (must fail) → models/services → endpoints → UI → bundle resources → deploy → verification

## Parallel Example: User Story 1

```text
T017 test_me.py            || T018 App.test.tsx
then T019 identity.py → T020 /api/me
     T021 api.ts (parallel with T019/T020) → T022 App.tsx
```

## Parallel Example: User Story 3

```text
T033 test_secret_status.py || T034 test_poc1_secret_check.py || T035 verify V6–V8 || T038 secret_scope.yml
then T036 secrets_status.py || T037 poc1_secret_check.py
then T039 job.yml → T040 app.yml secret → T041 UI → T042 deploy → T043 runs ×3
```

## Implementation Strategy

### MVP (tracker "Pass means")

1. Phase 1 + Phase 2
2. Phase 3 (US1) + Phase 4 (US2) → app RUNNING at its URL showing name and groups
3. **STOP and VALIDATE**: V1–V5, two-user screenshots, then `scripts/teardown.sh stop`
   → this alone satisfies the tracker's pass condition for POC 1

### Incremental delivery

4. US3 (secret + job) → V6–V8 → completes the tracker's "what to test"
5. US4 teardown automation → Polish → OUTCOME.md and tracker update

### Cost rule (Principle III)

End **every** working session with `scripts/teardown.sh stop` (T046), even mid-phase.
