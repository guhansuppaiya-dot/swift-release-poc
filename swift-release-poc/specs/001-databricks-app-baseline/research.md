# Research: POC 1 – Databricks Apps Deployment Baseline

**Feature**: `001-databricks-app-baseline` | **Date**: 2026-11-27
**Method**: Databricks CLI v1.16.1 bundle schema (`databricks bundle schema`), CLI help
(`bundle deployment bind`, `apps run-local`, `apps logs`), live workspace inspection of
`swift-hello`, and Databricks Apps platform behaviour known as of 2026-11. Items marked
**VERIFY** are checked by the verification script and recorded in `evidence/`.

---

## R1. Managing the existing app `swift-hello` from the bundle

- **Decision**: Define `resources.apps.swift_release_app` with `name: swift-hello`, then run
  `databricks bundle deployment bind swift_release_app swift-hello -t dev` **once** before the
  first `bundle deploy`. For apps, the `RESOURCE_ID` argument is the app name.
- **Rationale**: Satisfies FR-004 / SC-006 (no second app) and Principle IV (existing resources
  are bound, not click-ops). The bind is recorded in bundle state in the workspace, so it
  survives clean checkouts.
- **Alternatives considered**: `databricks apps import` (experimental, generates a new bundle;
  unnecessary since we author the bundle); deleting and recreating the app from the bundle
  (loses the existing URL and service principal; rejected).

## R2. Target mode and name prefixes

- **Decision**: Target `dev` is declared **without** `mode: development`; set
  `workspace.root_path` explicitly under the current user's home.
- **Rationale**: Development mode adds name prefixes to deployed resources. A prefixed app name
  would no longer match `swift-hello` and would break the bind / create a second app (edge case
  in spec). No prefixes also keeps the secret scope name stable (`swift-poc`).
- **Alternatives considered**: `mode: development` with `presets.name_prefix: ""` (works but is
  less obvious; rejected for simplicity).

## R3. Signed-in user identity and groups

- **Decision**:
  - Name/email come from platform-forwarded headers `X-Forwarded-Email`,
    `X-Forwarded-Preferred-Username`, `X-Forwarded-User`.
  - Groups come from the user's own token in `X-Forwarded-Access-Token` (on-behalf-of user
    authorisation enabled by `user_api_scopes`), calling the Databricks SDK
    `current_user.me()` with a client built **only** from that token
    (`Config(host=..., token=<user token>, auth_type="pat")`).
  - Requests with no `X-Forwarded-Email` → `401`. Missing user token → identity returned with
    `groups_status: "unavailable"` (edge case: name/email still shown).
- **Rationale**: FR-009 requires the identity forwarded by the platform, not the app's service
  principal. Inside the app the SP credentials (`DATABRICKS_CLIENT_ID/SECRET`) are in the
  environment; an SDK client with default auth would silently use the SP, so the client MUST be
  constructed with explicit token auth.
- **Alternatives considered**: Looking up groups with the app SP via SCIM (needs broader grants,
  violates least privilege, and does not prove per-user tokens that POC 3 needs);
  `forward_user_access_token` (private preview; not needed because `user_api_scopes` is
  public preview and already effective on `swift-hello`).

## R4. User API scopes (least privilege)

> **Superseded by implementation finding F-01 (2026-11-27)**: both scopes are platform defaults and
> the API rejects them as explicit `user_api_scopes`; the field is omitted. See `evidence/findings.md`.


- **Decision**: Declare `user_api_scopes: [iam.current-user:read]` only. Add
  `iam.access-control:read` **only if** the verification shows `/api/me` cannot return groups
  with the single scope (recorded as a finding).
- **Rationale**: `current_user.me()` needs only `iam.current-user:read`; constitution Principle V
  (least privilege) overrides the plan input, which listed both scopes. `swift-hello` currently
  has both effective; the bundle deploy narrows it.
- **Alternatives considered**: Keep both scopes as in the plan input (rejected unless proven
  necessary).
- **Note**: Changing user scopes may require users to re-consent on next visit; expected.

## R5. Secret scope and secret delivery

- **Decision**:
  - Scope `swift-poc` is defined in the bundle (`resources.secret_scopes.swift_poc`,
    Databricks-backed). The secret **value** is put out-of-band with
    `databricks secrets put-secret swift-poc demo-key` (never in git).
  - App access: app resource `demo-secret` of type `secret` (scope `swift-poc`, key `demo-key`,
    permission `READ`). The platform grants the app SP READ on the scope automatically.
  - `app.yaml` maps it to env var `DEMO_SECRET` via `valueFrom: demo-secret`.
  - App exposes only `available: true|false` (FR-014).
- **Rationale**: Scope as code (Principle IV) and `bundle destroy` removes it; values stay out of
  the repo (FR-012). Resource-based delivery means the app never calls the secrets API itself.
- **Alternatives considered**: Creating the scope by CLI only (click-ops-like, not destroyed with
  the bundle); Azure Key Vault-backed scope (needs Azure rights; out of scope).
- **Risk**: If the workspace restricts scope creation to admins, deploy fails on the scope →
  fallback: admin creates `swift-poc`, remove it from the bundle, record as PARTIAL (spec edge case).

## R6. Job identity and secret read

- **Decision**: `resources.jobs.poc1_secret_check` with one `spark_python_task` running
  `src/jobs/poc1_secret_check.py` on **serverless** compute (`environments` with client `"2"`).
  It reads the secret with `WorkspaceClient().dbutils.secrets.get("swift-poc","demo-key")`,
  checks it is non-empty, and prints only `SECRET_READ=OK length_bucket=<n>` — never the value or
  a hash. Scope/key names passed as job parameters. Job runs as the deploying user in dev.
- **Rationale**: Serverless → no cluster left billing (Principle III). Deploying user owns the
  scope (MANAGE) so no extra ACL is needed.
- **Alternatives considered**: `run_as` the app's service principal (better least privilege,
  but requires the Service Principal User role on that SP; not guaranteed for a non-admin —
  recorded as follow-up for POC 4 / real build, see Complexity Tracking).

## R7. Serving the React SPA from FastAPI

- **Decision**: Vite builds `src/frontend` into `src/backend/static/` (`build.outDir`,
  `emptyOutDir: true`). FastAPI mounts API routes under `/api/*` and serves `static/` with an
  SPA fallback to `index.html`. App `source_code_path: ./src/backend`. Because `static/` is
  git-ignored build output, `databricks.yml` adds `sync.include: [src/backend/static/**]`.
  The frontend build runs locally (or in CI) **before** `bundle deploy`.
- **Rationale**: One app, one URL (FR-001). Prebuilding avoids a Node toolchain at app start and
  keeps the uploaded source small. No `package.json` in the app source dir, so the platform does
  not try an npm build.
- **Alternatives considered**: Let Databricks Apps run `npm install && npm run build` on deploy
  (slower start, Node version controlled by platform); separate frontend host (violates FR-001).

## R8. App runtime, start command and Python version

- **Decision**: `src/backend/app.yaml` command:
  `["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`; platform supplies
  `DATABRICKS_APP_PORT` (8000). Dependencies come from `src/backend/requirements.txt`,
  generated from `pyproject.toml` with `uv export --no-hashes --no-dev`.
  Code targets `requires-python >=3.11` and is developed/tested locally on 3.12.
- **Rationale**: Databricks Apps installs from `requirements.txt` and runs its own managed Python
  runtime (3.11 at the time of writing), which may differ from AD-03's 3.12. **VERIFY**: `/api/health`
  returns `python_version`; the evidence records the actual runtime. Flagged in plan as AD-03
  deviation.
- **Alternatives considered**: Pin 3.12-only syntax (would fail if runtime is 3.11).

## R9. Verification and evidence

- **Decision**: `scripts/verify_poc1.py` (run with `uv run`) using the Databricks SDK
  (profile `swift-poc`) and `httpx`:
  1. App status (`apps.get`) and latest deployment state.
  2. `GET /api/health`, `/api/me`, `/api/secret-status` on the app URL with the engineer's OAuth
     bearer token (from the CLI profile); times the `/api/me` call (SC-003 proxy).
  3. Latest `poc1_secret_check` run state(s) and run output.
  4. Secret-leak scan: fetches the secret value locally (`secrets.get_secret`, base64-decoded,
     held in memory only) and searches job output and `databricks apps logs` output; reports
     only the match count.
  5. Duplicate-app check (count of apps named `swift-hello*`).
  6. `--teardown-check` mode: app compute state `STOPPED` or app absent; no active job runs.
  Writes `evidence/verify-<UTC timestamp>.json` and a short `.md` summary (PASS/FAIL per check).
- **Rationale**: Principle VI (scripted verification), FR-016, SC-002..SC-007.
- **Alternatives considered**: Bash with `jq` (harder to test, weak on Windows/WSL quoting);
  Playwright for the two-user check (needs two interactive logins; manual screenshots suffice
  per FR-017).
- **Note**: Bearer access to app URLs requires an OAuth token (U2M profile), not a PAT. **VERIFY**.

## R10. Testing strategy

- **Decision**: Backend: `pytest` + `pytest-cov` (gate ≥80%) with FastAPI `TestClient`, SDK
  client mocked at a single `identity` service seam. Verification script: unit tests for the
  leak-scan and result-formatting functions. Frontend: one Vitest + Testing Library test for the
  identity card (loading / success / groups-unavailable / error).
- **Rationale**: Principle VI; Simplicity keeps frontend tests minimal.

## R11. Frontend stack scope for POC 1

- **Decision**: React 19 + Vite + TypeScript + Tailwind v4 + TanStack Query. **Omit** TanStack
  Router and shadcn/ui for POC 1 (single page, one card).
- **Rationale**: Principle VII (Simplicity); both are additive later and do not affect what POC 1
  proves. Logged in Complexity Tracking as a deliberate omission.

## R12. Teardown

- **Decision**: Two documented paths:
  - Stop: `databricks apps stop swift-hello -p swift-poc` (keeps bundle-managed definitions).
  - Destroy: `databricks bundle destroy -t dev --auto-approve` (removes app `swift-hello`, job,
    and secret scope). Then `verify_poc1.py --teardown-check`.
- **Rationale**: FR-018, SC-007, Principle III.
- **Caution**: After destroy, `swift-hello` (its URL and SP) is gone; a later POC would create a
  new app from the bundle. Use **stop** between sessions; **destroy** only at POC close.
