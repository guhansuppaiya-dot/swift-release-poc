<!--
Sync Impact Report
- Version change: 1.0.0 → 1.1.0
- Bump rationale: MINOR. The Technology Stack section gains binding rules (table library,
  test tooling, hand-maintained API client); no principle is removed or redefined.
- Modified principles:
  - VI. Verifiable: frontend testing bullet reworded; Playwright removed (Vitest +
    Testing Library against src/frontend/src/test/mockHttp.ts)
- Modified sections:
  - Technology Stack & Sandbox Constraints → Frontend: adds TanStack Table v9 (replaces
    AG Grid; AG Grid Enterprise licence caveat no longer applies), the frontend test
    tooling, and the rule that src/frontend/src/client is committed and maintained by hand
    (no @hey-api/openapi-ts generation)
- Added sections: none
- Removed sections: none
- Templates reviewed (not modified, read at runtime):
  ✅ .specify/templates/plan-template.md (Constitution Check picks up the amended text)
  ✅ .specify/templates/spec-template.md (no tool references)
  ✅ .specify/templates/tasks-template.md (no tool references)
- Follow-up TODOs:
  - If AD-04 in SR_App_Architecture.xlsx names AG Grid, the switch to TanStack Table is an
    ADR deviation and MUST be flagged in specs/002-frontend-foundation/plan.md with the ADR ID.
  - specs/002-frontend-foundation (spec, plan, research, quickstart, contracts, tasks) still
    references AG Grid / Playwright / MSW / openapi-ts.
-->

# Swift Release POC Constitution

## Core Principles

### I. Prove-or-Disprove

- Every feature MUST be exactly one sandbox POC from `docs/source/App POC tracker.xlsx`
  and MUST name its tracker POC number and phase (1–3).
- Every spec MUST state explicit, measurable pass/fail criteria and trace them to the
  architecture IDs they validate in `docs/source/SR_App_Architecture.xlsx`
  (AD-xx, OD-xx, NFR-xxx, TR-xx).
- Evidence (command output, screenshots, timings, logs) MUST be recorded in the feature's
  spec folder (`specs/NNN-*/evidence/`) and the outcome stated as PASS, FAIL or PARTIAL.
- A FAIL is a valid outcome; it MUST be documented with the fallback it triggers
  (e.g. OD-01 Azure Postgres fallback) rather than worked around silently.

Rationale: the POCs exist to decide whether Databricks Apps is viable for Swift Release;
unrecorded or untraceable results cannot inform that decision.

### II. Synthetic Data Only

- No ELC, customer, or production data MAY be used, copied, or referenced in any environment.
- All datasets MUST be generated synthetically and reproducibly (seeded scripts in the repo).
- SAP MUST always be a mock API; no real SAP endpoint, credential, or route is permitted.

Rationale: the sandbox workspace is outside ELC's controls and data agreements.

### III. Cost Discipline

- Billed resources (Databricks Apps compute, Lakebase instances, SQL warehouses, jobs
  clusters) MUST be stopped or destroyed at the end of each test session.
- Every feature's tasks MUST include an explicit teardown task, and a feature is not done
  until teardown is executed and verified (e.g. `databricks apps get` shows compute stopped).
- Serverless and smallest viable sizes MUST be used unless the POC is measuring scale.

Rationale: the sandbox bills continuously; idle resources waste budget with no evidence gain.

### IV. Infrastructure as Code

- All workspace resources MUST be defined in Databricks Asset Bundles and deployed with
  Databricks CLI v1.16 or newer using profile `swift-poc`.
- Resources that already exist (e.g. app `swift-hello`) MUST be bound into the bundle
  (`databricks bundle deployment bind`) rather than managed by hand.
- Click-ops in the workspace UI is permitted only for read-only inspection or for steps
  that require admin rights the team lacks; any such step MUST be documented in the plan.

Rationale: the real build deploys via bundles across DEV/QA/UAT/PROD; the POC must prove
that path, and reproducible deploys make teardown and rebuild cheap.

### V. Security by Default

- Users MUST sign in through workspace identity (Entra); the app MUST NOT implement its
  own credential store.
- The app service principal and job identities MUST hold least privilege: only the scopes,
  grants, and secret ACLs the POC requires.
- Secrets MUST live only in Databricks secret scopes, MUST NOT be committed, and MUST NOT
  appear in logs, responses, or evidence files.
- Per-user authorization (on-behalf-of user tokens) and Unity Catalog row filters MUST be
  used wherever a POC reads user-scoped data.

Rationale: Swift Release is a GxP / Part 11 quality-release system; security shortcuts in
the POC would invalidate its conclusions.

### VI. Verifiable

- Backend code MUST maintain at least 80% test coverage (pytest + coverage).
- Every POC MUST ship a scripted verification (shell or Python) that checks its pass/fail
  criteria against the deployed resources and writes results into `evidence/`.
- Frontend logic with behaviour beyond display SHOULD have Vitest + Testing Library tests,
  run against the in-house fake backend `src/frontend/src/test/mockHttp.ts`; no other
  HTTP-mocking or browser end-to-end tool is used.

Rationale: a POC result is only trustworthy if it can be re-run and reproduced.

### VII. Simplicity

- Build only the minimum code needed to prove the POC hypothesis; no speculative
  abstractions, shared frameworks, or features beyond the spec.
- Each additional dependency, service, or layer MUST be justified in the plan's
  Complexity Tracking section.
- Code reused by later POCs is extracted only when a second POC actually needs it.

Rationale: POCs are throwaway-tolerant; complexity slows learning and hides results.

## Technology Stack & Sandbox Constraints

- **Frontend**: React 19 + Vite + TypeScript; Tailwind CSS v4 + shadcn/ui; TanStack Router
  and TanStack Query; TanStack Table v9 for data tables (headless, styled with shadcn/ui,
  server-side paging and sorting). Further libraries follow
  `docs/source/Swift_Release_Frontend_Matrix (1).html`.
- **Frontend testing**: Vitest + Testing Library only (see Principle VI).
- **API client**: the typed client in `src/frontend/src/client` is committed and maintained
  by hand; there is no generation step, so backend API changes MUST be mirrored there in
  the same change.
- **Backend**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, Databricks SDK;
  dependency and environment management with `uv`.
- **Data**: Lakebase as the writable application database (fallback Azure Postgres per OD-01);
  serverless SQL warehouse for reads from Unity Catalog.
- **Deployment**: Databricks Asset Bundles, target `dev`, workspace
  `adb-7405614359250134.14.azuredatabricks.net` (Azure eastus sandbox).
- **CI**: GitHub Actions.
- **Known sandbox limits** (MUST be stated as out of scope where relevant, never claimed as
  proven): ELC production sign-in path, real SAP route, ELC network / China access,
  production data volumes. The team is not workspace admin; admin-only steps MUST be flagged
  as risks.
- Any deviation from this stack, or from an ADR in the architecture workbook, MUST be
  flagged in `plan.md` with the ADR ID and justification.

## Development Workflow & Quality Gates

- Spec-driven flow per POC: `/speckit-specify` → `/speckit-clarify` → `/speckit-plan` →
  `/speckit-checklist` (optional) → `/speckit-tasks` → `/speckit-analyze` →
  `/speckit-implement`; one feature folder per POC.
- Gate to plan: spec has measurable pass/fail criteria and traceability (Principle I).
- Gate to implement: plan passes the Constitution Check; `/speckit-analyze` reports no
  CRITICAL issues.
- Gate to done: verification script passes or the failure is documented, evidence is
  recorded, teardown is verified, backend coverage ≥ 80%, and work is committed.
- Each phase's output is committed separately so every step has a reviewable diff.
- Tracker status columns (Darshan / Guhan) are updated with the POC outcome.

## Governance

- This constitution overrides plans, tasks, and ad-hoc practices. Where a plan conflicts
  with it, the plan is changed or the conflict is justified in Complexity Tracking.
- Conflicts between a plan and an ADR in `SR_App_Architecture.xlsx` MUST be flagged in
  `plan.md` with the ADR ID; resolving them is a project decision, not an implementation one.
- Amendments are made via `/speckit-constitution`, recorded with a Sync Impact Report, and
  committed with a message naming the new version.
- Versioning follows semantic versioning: MAJOR for removing or redefining a principle,
  MINOR for adding a principle or section or materially expanding guidance, PATCH for
  clarifications and wording.
- Compliance is checked at every plan (Constitution Check) and at `/speckit-analyze`.

**Version**: 1.1.0 | **Ratified**: 2026-11-27 | **Last Amended**: 2026-12-01
