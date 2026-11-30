# POC 1 Outcome – Databricks Apps deployment baseline

**Tracker**: App POC tracker, POC #1 (Phase 1) | **Feature**: `001-databricks-app-baseline`
**Dates**: 2026-11-27 (MVP) – 2026-11-30 (secret + job, polish) | **Workspace**: Azure sandbox
`adb-7405614359250134` | **Data**: synthetic only

## Result

**PARTIAL (automated: PASS).** Everything the verification script can check passed on the deployed
app. Three criteria need people and are still open: the second user (SC-002), the manual time to
see identity (SC-003), and a teammate repeating the deploy (SC-008). The result becomes **PASS** when
T048 and T049 are recorded.

**Recommendation**: Databricks Apps is a viable host for Swift Release (AD-01 holds). Proceed to
POC 2 (Lakebase). The tracker fallback (hybrid hosting: web app on Azure, data and jobs in
Databricks) is **not needed** on current evidence.

## Success criteria

| ID | Criterion | Result | Evidence |
|---|---|---|---|
| SC-001 | One deploy command, no UI clicks, < 15 min | PASS: `scripts/deploy.sh` took 198 s (first) and 75–77 s (later) | `deploy.txt`, session log 2026-11-30 |
| SC-002 | 2/2 users see the correct name, email and groups | **Pending**: user A PASS automatically (V4: `elc-group`, `users` match); user B (Darshan) pending T048 | `verify-20261130T102839Z.md` |
| SC-003 | Identity shown < 5 s | Supporting PASS: `/api/me` 1.2–2.8 s. Manual measurement for both users pending T048 | V5 |
| SC-004 | Job 3/3 successful runs | PASS: 3/3 `SUCCESS`, `SECRET_READ=OK` | `job-runs.txt`, V7 |
| SC-005 | 0 secret matches in job output + app logs | PASS: 0 matches (3 job outputs + 417 app log lines). Repository scan also 0 | V8, `leak-scan.txt` |
| SC-006 | Exactly 1 app (no duplicate) | PASS: `swift-hello` bound, not recreated | V2, `bind.txt` |
| SC-007 | Nothing using compute after a session | PASS after every session: compute `STOPPED`, 0 active runs | `verify-*-teardown.md` |
| SC-008 | A second engineer repeats the deploy from the docs | **Pending** T049 | `repeat-deploy.txt` (to add) |

Full verification run `verify-20261130T102839Z`: V1–V8 all **PASS**. Run `verify-20261130T101909Z`
FAILED on a CLI log-fetch timeout before the F-08 fix; it is kept on purpose.

Quality gates: backend coverage 100% (gate ≥ 80%), 26 + 43 + 8 tests pass, ruff and tsc clean
(`coverage.txt`).

## Findings (details in `findings.md`)

| ID | Finding | Impact on the real build |
|---|---|---|
| F-01 | `iam.current-user:read` / `iam.access-control:read` are default app user scopes; declaring them is rejected (400) | Don't declare default scopes; declare only extra scopes (e.g. SQL in POC 3) |
| F-02 | The Apps runtime is **Python 3.11.18** | **AD-03 says 3.12** → open decision: accept 3.11 or confirm a 3.12 runtime |
| F-03 | The user token is forwarded with the default scopes; groups are read as the user, never as the app SP | Positive evidence for OD-11 (roles from Entra groups) and for POC 3 user authorisation |
| F-04 | The CLI OAuth (U2M) token works as a bearer token against the app URL | Automated smoke tests after deploy are possible in CI/CD (NFR-015) |
| F-05 | Secret scope names are workspace-global; `swift-poc` was taken. Non-admins **can** create scopes | Agree a scope naming convention per environment/owner |
| F-06 | A bundle-managed scope ACL removes the app SP's READ grant; the app SP id can't be interpolated | Always declare scope permissions in the bundle; pass the app SP id per environment |
| F-07 | Serverless Python tasks treat `sys.exit(0)` as a failure | Job entry points must not call `sys.exit(0)` |
| F-08 | `databricks apps logs --tail-lines 0` hangs | Use a bounded tail in automation |

The tasks also asked about scope-creation rights: allowed for a non-admin (F-05).

## Traceability

| ID | Topic | What POC 1 showed |
|---|---|---|
| AD-01 | Host on Databricks Apps | React SPA + FastAPI run as one app at one URL, deployed from code. **Confirmed** |
| AD-03 | Python / FastAPI back end | FastAPI + Pydantic v2 work; runtime is 3.11, not 3.12 (**deviation**, F-02) |
| AD-04 | React + TypeScript front end | React 19 + Vite + TS SPA served by FastAPI. AG Grid not exercised (POC 8 / POC 12) |
| AD-10 | Jobs from the same codebase | Serverless job deployed by the same bundle. It runs as the deploying user; an SP run-as identity is a follow-up (FR-015) |
| AD-13 | Entra sign-in, roles from groups | No app login prompt; forwarded identity and groups shown (user A; user B pending) |
| AD-27 | Secrets in a secret scope | App (env via resource) and job both read the secret; never exposed or logged |
| NFR-007 | Enterprise SSO / federation | Workspace (Entra) sign-in reused; the app holds no credentials |
| NFR-009 | Availability / health endpoint | `/api/health` live (V3) |
| NFR-015 | Deployed as code | Bind + bundle deploy/run only; teardown scripted. CI/CD not in scope (see follow-ups) |
| NFR-028 | Least privilege, secrets in scope | User-token client (no SP fallback), scope ACL limited to deployer MANAGE + app SP READ, leak scans 0 |
| OD-11 | Roles from Entra groups or app table | Groups readable per user with the user's own token → Entra-group roles are feasible |

## What the sandbox cannot prove

The ELC production sign-in path (PingID/Entra federation on the real tenant), real network
restrictions, and production SLAs. These are tracked against later POCs and the platform team.

## Follow-ups

1. Finish T048 (two users, screenshots, seconds to identity) and T049 (repeat deploy), then set
   the result to PASS and update the tracker (T053).
2. AD-03 Python version decision (F-02).
3. Job run-as service principal instead of the deploying user (needs the Service Principal User
   role; POC 4 / real build).
4. CI/CD with a deployment service principal (needs admin; OD-12).
5. Next: POC 12 Frontend foundation (proposed) and POC 2 Lakebase. `swift-hello` is kept
   (stopped) for reuse. Run `scripts/teardown.sh destroy` only if the team decides to retire it.
