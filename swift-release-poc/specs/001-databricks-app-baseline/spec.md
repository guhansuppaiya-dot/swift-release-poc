# Feature Specification: POC 1 – Databricks Apps Deployment Baseline

**Feature Branch**: `001-databricks-app-baseline`

**Created**: 2026-11-27

**Status**: Draft

**Input**: User description: "POC 1 – Databricks Apps deployment baseline for Swift Release. Prove that a React single-page frontend plus a FastAPI backend can run as one Databricks App deployed entirely from the CLI with a Databricks Asset Bundle. The bundle must manage the EXISTING app "swift-hello" (already created in the workspace, never deployed) by binding it, and must also deploy one trivial Databricks Job and give the app and job access to one secret scope. When a user opens the app URL they are signed in by the workspace identity and the home page shows their display name, email and group memberships (e.g. users, elc-group), obtained by the backend from the forwarded user identity. Backend exposes a health endpoint and a who-am-I endpoint. The job reads a secret (never prints it) and logs success; the app also proves it can read the secret at runtime without exposing it. Success criteria: deploy from a clean checkout with one bundle deploy plus one bundle run; correct name and groups shown for at least two different users; job run succeeds from the bundle; secret resolved and never logged; app compute stopped (or bundle destroyed) after the test so nothing keeps billing. Out of scope: Lakebase, row-level security, SAP, e-signature. Traceability: App POC tracker POC 1 Phase 1; AD-03/AD-04 hosting. Synthetic data only."

## POC Context & Traceability

| Item | Value |
|---|---|
| Tracker | `docs/source/App POC tracker.xlsx` — POC #1 "Deploy a basic app", Phase 1 |
| Hypothesis | Databricks Apps can host Swift Release's single-page web front end and API back end as one app, deployed only through code, with background jobs and secrets managed by the same deployment definition |
| Tracker "Pass means" | The app opens at its URL and shows the signed-in user's name and groups |
| Tracker "If it fails" | Fall back to a web app on Azure, with data and jobs staying in Databricks (hybrid hosting, AD-01 alternative) |
| Tracker "Admin help" | Needed if Databricks Apps is not enabled (it is enabled in the sandbox: app `swift-hello` exists) |
| Architecture IDs validated | AD-01 (host on Databricks Apps), AD-03 (Python API back end), AD-04 (React + TypeScript single-page front end), AD-10 (jobs deployed with the same bundle, own identity), AD-13 (workspace / Entra sign-in, roles from groups), AD-27 (secrets in a secret scope), NFR-007, NFR-009 (health endpoint), NFR-015 (deployed as code), NFR-028 (least privilege, secrets in scope) |
| Related open decision | OD-11 (roles from Entra groups vs app table) — this POC provides evidence that group memberships are readable by the app |
| Outcome recording | PASS / FAIL / PARTIAL with evidence in `specs/001-databricks-app-baseline/evidence/` |

> Note: the input cites "AD-03/AD-04 hosting". In the architecture workbook the hosting decision is
> **AD-01**; AD-03 and AD-04 are the back-end and front-end stack decisions. All three are traced above.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Signed-in user sees their identity in the deployed app (Priority: P1)

A Swift Release team member opens the app's URL in a browser. They are signed in automatically
through their workspace identity (no separate login or password in the app) and the home page
shows their display name, email address and the groups they belong to (for example `users`,
`elc-group`).

**Why this priority**: This is the tracker's literal pass condition for POC 1 and the core question
of Phase 1: can Databricks Apps host the app and know who the user is? Every later POC (per-user
access, e-signature, approvals) depends on it.

**Independent Test**: After a deployment, open the app URL as user A, record the shown name, email
and groups, compare them with the user's workspace profile; repeat as user B.

**Acceptance Scenarios**:

1. **Given** the app is deployed and running, **When** a workspace user with access opens the app URL,
   **Then** they reach the home page without an app-specific login prompt and see their own display
   name, email and complete list of group memberships.
2. **Given** two different users (A and B) with different group memberships, **When** each opens
   the app, **Then** each sees only their own identity and groups, matching their workspace profile.
3. **Given** the app is running, **When** an automated check calls the app's health check,
   **Then** it reports healthy without relying on the user's identity headers.
4. **Given** the app is running, **When** a signed-in user requests their identity from the app's
   "who am I" service, **Then** it returns the same name, email and groups the home page shows.

---

### User Story 2 - Engineer deploys the whole stack from code with the existing app (Priority: P1)

An engineer, starting from a clean checkout of the repository, deploys the complete POC (the app,
one background job, and the link to one secret scope) to the sandbox workspace using only command-line
deployment commands. The deployment takes over the app `swift-hello` that already exists in the
workspace instead of creating a second app.

**Why this priority**: The constitution (Principle IV) and NFR-015 require code-only deployment; the
tracker requires deployment "from the repo with the CLI and an Asset Bundle". If this fails, the
hosting choice cannot be promoted across DEV/QA/UAT/PROD.

**Independent Test**: In a fresh clone, run the documented deployment steps (one deploy plus one
start/run step) and confirm the app reports a successful deployment and is reachable at its existing
URL, with no manual steps in the workspace UI.

**Acceptance Scenarios**:

1. **Given** a clean checkout and an authenticated engineer, **When** they run the documented deploy
   step followed by the documented run step, **Then** the app `swift-hello` shows a successful
   deployment and a running status at its existing URL.
2. **Given** the app `swift-hello` existed before any deployment, **When** the deployment completes,
   **Then** no second app has been created and the deployment definition now manages `swift-hello`.
3. **Given** a successful deployment, **When** the engineer redeploys without changes, **Then** the
   deployment succeeds and the app keeps working (repeatable deploy).
4. **Given** a deployment definition with an error, **When** the engineer validates it before
   deploying, **Then** the error is reported and nothing is changed in the workspace.

---

### User Story 3 - Background job and app read a secret safely (Priority: P2)

The background job deployed with the app, when run, reads a synthetic value from the secret scope and
records that it succeeded, without ever revealing the value. The app also confirms at runtime that it
can read the same secret and shows only a yes/no indicator, never the value.

**Why this priority**: AD-10 and AD-27 require jobs from the same codebase and credentials in a secret
scope; Phase 2 POCs (SAP posting queue, outbound network) need both. It is P2 because the tracker's
pass condition can be met without it, but the tracker's "what to test" includes it.

**Independent Test**: Trigger the job from the deployment tooling, check it completes successfully,
and search the job output and app logs for the secret value (it must not appear).

**Acceptance Scenarios**:

1. **Given** the secret scope contains the synthetic secret, **When** the job is run through the
   deployment tooling, **Then** the run succeeds and its output states that the secret was read,
   without the secret value.
2. **Given** the app is running, **When** a user views the home page or calls the app's secret
   status check, **Then** they see that the secret is available (yes/no only).
3. **Given** the secret is missing or access is denied, **When** the job runs or the app checks it,
   **Then** the job fails with a clear "secret not available" message and the app shows "not
   available", in both cases without leaking scope contents or stack traces containing values.
4. **Given** all job output and app logs from the test session, **When** they are searched for the
   synthetic secret value, **Then** zero matches are found.

---

### User Story 4 - Engineer tears everything down so nothing keeps billing (Priority: P2)

At the end of each test session the engineer stops the app's compute, or removes the deployed
resources entirely, using command-line steps, and confirms that no billed POC resource is left running.

**Why this priority**: Constitution Principle III makes teardown part of the definition of done; the
sandbox bills app compute continuously.

**Independent Test**: Run the documented teardown, then query the workspace and confirm the app's
compute is stopped (or the app and job are gone) and no job runs are active.

**Acceptance Scenarios**:

1. **Given** the app is running, **When** the engineer runs the "stop" teardown, **Then** the app's
   compute shows as stopped and the app definition is kept for the next session.
2. **Given** the POC is complete, **When** the engineer runs the "destroy" teardown, **Then** the app
   and job managed by the deployment are removed from the workspace.
3. **Given** teardown has run, **When** the verification script checks the workspace, **Then** it
   records in the evidence folder that no POC 1 compute is running.

### Edge Cases

- A user who is signed in but belongs to no groups other than the default: the home page MUST show
  the default membership (e.g. `users`) or "no additional groups", never an error.
- A user with many groups (e.g. 50+): all groups MUST be shown (scrollable or wrapped list), none silently dropped.
- The forwarded user identity is missing (e.g. request made directly to the back end without going
  through the platform sign-in): the "who am I" service MUST reject the request as unauthenticated
  rather than return a default or service identity.
- Group lookup is slow or fails: the home page MUST still show name and email and state that groups
  could not be loaded.
- The app is opened while its compute is stopped: the platform's "app not running" page is
  acceptable; this is recorded as expected behaviour, not a failure.
- Binding the existing app fails (e.g. the deployment definition's app name differs from
  `swift-hello`): deployment MUST stop with an error rather than create a second app.
- The engineer lacks rights to create the secret scope or grant access: this MUST be recorded as an
  admin-help risk in the evidence, and the POC outcome becomes PARTIAL for User Story 3.
- Running the job while a previous run is still active: the second run is either queued or rejected; it MUST NOT expose the secret.

## Requirements *(mandatory)*

### Functional Requirements

**Hosting & deployment**

- **FR-001**: The POC MUST deliver one app consisting of a single-page web front end and an API back
  end, served together from one Databricks App at one URL.
- **FR-002**: The app, the background job, the secret scope, and the app's access to the secret
  MUST be defined in one deployment definition stored in the repository. The job's access comes
  from its run identity (see FR-015).
- **FR-003**: After one-time setup (binding the existing app and setting the secret value),
  deployment MUST be possible from a clean checkout with a single documented command-line deploy
  step that builds, deploys and starts the app, with no manual workspace UI actions.
- **FR-004**: The deployment definition MUST take over management of the existing app `swift-hello`
  and MUST NOT create an additional app.
- **FR-005**: Redeploying an unchanged definition MUST succeed and leave the app working.
- **FR-006**: Deployment steps and their exact commands MUST be documented in the feature folder so
  another team member (e.g. Darshan) can repeat them.

**Identity**

- **FR-007**: Users MUST be signed in by the workspace identity (Entra) before reaching the app; the
  app MUST NOT have its own login form or store passwords.
- **FR-008**: The home page MUST display the signed-in user's display name, email address and all
  group memberships.
- **FR-009**: The app MUST provide a "who am I" service returning the signed-in user's display name,
  email and groups, derived from the identity forwarded by the platform, not from the app's own
  service identity.
- **FR-010**: The "who am I" service MUST reject requests that carry no forwarded user identity.
- **FR-011**: The app MUST provide a health check that reports app status without depending on
  forwarded user headers (the platform still requires the caller to be signed in) and without
  exposing user or secret data.

**Secrets & job**

- **FR-012**: One secret scope MUST hold one synthetic secret; the secret's value MUST NOT be stored
  in the repository.
- **FR-013**: The background job MUST read the secret and report success or failure without printing,
  logging or returning the value (masked output is acceptable).
- **FR-014**: The app MUST confirm at runtime whether the secret is readable and expose only a
  yes/no status to users.
- **FR-015**: The app's identity MUST have read-only access to that one secret scope and no other
  grants beyond what this POC needs (least privilege). In the sandbox the job runs as the deploying
  engineer (accepted POC limitation: assigning a service-principal run identity needs admin rights;
  see plan Complexity Tracking). The job's run identity MUST be recorded in evidence, and
  least-privilege job identity is carried forward to POC 4.

**Verification, evidence & teardown**

- **FR-016**: A scripted verification MUST check: deployment status, app reachable and healthy,
  "who am I" response for the current user, job run result, and absence of the secret value in job
  output and app logs; results MUST be written to the evidence folder.
- **FR-017**: Manual evidence for the two-user check (screenshots or recorded responses for users A
  and B, with emails partially masked) MUST be stored in the evidence folder.
- **FR-018**: Command-line teardown MUST be provided in two forms: "stop" (stop app compute, keep
  definitions) and "destroy" (remove the app and job managed by the deployment).
- **FR-019**: The final POC outcome (PASS / FAIL / PARTIAL) with a short rationale and the fallback
  triggered on failure MUST be recorded in the evidence folder and reflected in the tracker status.

**Constraints**

- **FR-020**: Only synthetic data MUST be used; the secret is a dummy value.
- **FR-021**: Out of scope: writable app database (Lakebase), row-level security / per-user data
  access, SAP integration, e-signature, CI pipeline automation (manual CLI runs are sufficient for POC 1).

### Key Entities

- **Signed-in user identity**: who is using the app — display name, email, list of group names;
  supplied by the platform's sign-in, never entered in the app.
- **Deployment definition**: the repository-held description of the app, the job, and their secret
  access; it is the single source for deploy, redeploy and destroy.
- **Secret**: one synthetic credential held in one secret scope; only its availability (yes/no) is
  ever visible.
- **Job run**: one execution of the background job — status (succeeded/failed), start/end time, and a
  message stating whether the secret was read.
- **Evidence record**: the POC's verification outputs, screenshots, timings, teardown proof and
  final PASS/FAIL/PARTIAL outcome.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From a clean checkout (one-time setup already done), an engineer brings the app to
  "running" with 1 deploy command and zero manual UI actions, in under 15 minutes end-to-end
  (excluding first-time tool installation).
- **SC-002**: For 2 out of 2 distinct test users, the displayed name, email and group list match
  their workspace profile exactly (100% match, no missing or extra groups).
- **SC-003**: A signed-in user sees their identity on the home page within 5 seconds of opening the
  URL while the app is running (measured manually for users A and B; the automated identity-service
  response time is recorded as a supporting measure).
- **SC-004**: The background job, triggered through the deployment tooling, completes successfully in
  3 out of 3 consecutive runs.
- **SC-005**: Searching all job output and app logs from the test session for the secret value returns
  0 matches.
- **SC-006**: After the deployment, the workspace contains exactly 1 app for this POC (`swift-hello`),
  i.e. 0 duplicate apps were created.
- **SC-007**: Within 10 minutes after the test session ends, 0 POC 1 resources are consuming compute
  (app compute stopped or app destroyed; no active job runs), confirmed by the verification script.
- **SC-008**: The deployment can be repeated by a second team member following only the documented
  steps, succeeding on the first attempt.

## Assumptions

- The sandbox workspace (Azure eastus, workspace 7405614359250134) has Databricks Apps enabled; the
  app `swift-hello` exists, has never been deployed, and is owned by the engineer running the POC.
- Users reach the app through the platform's built-in sign-in; the platform forwards the user's
  identity to the app. Reading the user's group memberships is expected to need only the
  "current-user read" permission (least privilege); if groups are not returned, "access-control
  read" is added and the gap is recorded as a finding.
- The two test users are Guhan and Darshan (both workspace users; at least one in `elc-group`);
  both have "can use" permission on the app.
- The engineer can create a secret scope in the sandbox; if workspace admin rights are needed,
  this is escalated per the tracker's "Admin help" column and recorded as a risk.
- The background job runs on serverless compute so no cluster needs to be provisioned or left running.
- Front end and back end are served from the same app (single URL, no separate web host).
- Deployment is run from an engineer's machine using the current Databricks CLI (v1.16+) with
  profile `swift-poc`; CI automation is deferred to a later POC or the real build.
- The sandbox cannot prove the ELC production sign-in path (PingID behind Entra, conditional
  access); results apply to workspace sign-in only.
- Performance targets in the success criteria are POC sanity thresholds, not production NFRs.
