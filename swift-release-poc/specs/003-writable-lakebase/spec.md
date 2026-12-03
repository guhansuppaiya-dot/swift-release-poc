# Feature Specification: POC 2 – Writable Lakebase

**Feature Branch**: `003-writable-lakebase`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "POC 2 – Writable Lakebase (functionality only, no performance targets): smallest Lakebase instance, Alembic migrations, one transaction writing decision + e-signature + audit + SAP queue message, optimistic version lock (409 on stale), read a synced table; plug into the existing CaseSource adapter so the POC 12 worklist/detail read real rows; synthetic data; delete the instance after each session."

## POC Context & Traceability

| Item | Value |
|---|---|
| Tracker | POC #2 "Writable Lakebase", **Phase 1** (`docs/source/App POC tracker.xlsx`) |
| What to test (tracker) | Create the smallest instance. Run schema migrations. Save a decision, signature, audit event and queue message in one transaction. Test two users editing the same case (version lock). Read a synced table from the data layer |
| Hypothesis | The app can own a writable managed database inside the workspace. It can: build its schema with versioned migrations; save a release decision with its signature, audit event and SAP queue message all-or-nothing; stop two users deciding the same case; and read engine results kept in sync from the governed catalog |
| Pass means (tracker) | Transactions and migrations work, and the synced table is readable |
| If it fails (tracker) | Use a separate managed Postgres database (Azure). Record which capability failed (instance creation, writes, transactions, sync) |
| Admin help (tracker) | Lakebase availability in the region; possibly rights to create a database instance or synced table (the team is not workspace admin) |
| Builds on | POC 1 (`001-databricks-app-baseline`): app `swift-hello`, bundle, deploy/teardown/verify scripts, workspace identity. POC 12 (`002-frontend-foundation`): Home, worklist and case detail pages, the case-source adapter with its synthetic source (seed 20261130, 500 cases), the decision form and the conflict message |
| Architecture IDs exercised | AD-05 (writable app database, open decision OD-01), AD-03 (back end incl. versioned migrations), AD-07 (synced read models for lists, OD-07), AD-17 (insert-only audit trail), AD-21 (source behind an adapter with a mock), AD-23 (optimistic locking), AD-26 (migrations as a deploy step), SEQ-01 step 5 (decision, signature, audit event and outbox message saved in one transaction), state machine "Release case", NFR-003, NFR-026, NFR-027 |
| Scope note | **Functionality only.** This POC proves that each capability works or doesn't. Speed, volume and accessibility targets are out of scope (team decision 2026-12-01) |
| Outcome recording | PASS / FAIL / PARTIAL with evidence in `specs/003-writable-lakebase/evidence/` |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The pages show real cases from the app's own database (Priority: P1)

An engineer runs one scripted setup for a test session. It creates the smallest app database,
builds the schema from empty with versioned migrations and loads the same 500 synthetic release
cases POC 12 used. The app is then switched from the synthetic in-memory source to the database.
A QC analyst opens Home, the worklist and a case detail and sees the same pages as in POC 12, but
the rows now come from the database.

**Why this priority**: without a database that can be created, migrated and read by the app,
nothing else in this POC can be tested. It also proves the adapter design: pages don't change
when the source changes.

**Independent Test**: run the setup, deploy, and open the three pages. Home shows 500 cases, the
worklist counts match Home, and a case detail opens. A database query returns the same counts.

**Acceptance Scenarios**:

1. **Given** no app database exists, **When** the setup runs, **Then** a database is created at
   the smallest size, all migrations are applied in order, and 500 synthetic cases are loaded.
2. **Given** the schema is up to date, **When** the migrations run again, **Then** nothing changes
   and the run reports the schema as current.
3. **Given** a populated database, **When** a new migration is added and applied (for example a new
   optional field on the release case), **Then** it applies without losing or changing existing
   cases or decisions.
4. **Given** the app is configured for the database, **When** the analyst opens Home, the worklist
   and a case detail, **Then** they show database rows, with the same behaviour as in POC 12
   (paging, sorting, filters, deep links, status counts that match the worklist).
5. **Given** the app is configured for the synthetic source (local development and front-end
   tests), **When** it runs, **Then** it works without any database, as in POC 12.

---

### User Story 2 - A release decision is saved completely or not at all (Priority: P1)

A QC analyst opens a case that is awaiting a decision and submits Approve. The app saves, as one
unit:
- the decision;
- a signature record (who signed, their name, when and what it means);
- an audit event;
- a SAP posting message waiting in the queue.

The case moves to its next status and its version goes up by one. The confirmation is now real,
not a preview: after a reload, the case shows the decision and who signed it. If anything goes
wrong part-way, nothing is saved and the case is unchanged.

**Why this priority**: this is the core Part 11 pattern of the product (SEQ-01 step 5). Without
an all-or-nothing save, a decision could exist without its signature, audit event or SAP message.

**Independent Test**: submit one decision of each type and query the database. Each decision has
exactly the expected linked records. Then force a failure at each write step and confirm nothing
was saved.

**Acceptance Scenarios**:

1. **Given** a case awaiting a decision, **When** the analyst submits Approve, **Then** one decision,
   one signature record, one audit event and one SAP posting message are saved together. The case
   status becomes Posting and its version goes up by one.
2. **Given** a case awaiting a decision, **When** the analyst submits Reject with a valid reason,
   **Then** one decision (with the reason), one signature record and one audit event are saved, and
   no SAP posting message. The case status becomes Rejected.
3. **Given** a case awaiting a decision, **When** the analyst sends it to SQA Review with a valid
   reason, **Then** one decision and one audit event are saved, and no signature record or SAP
   message. The case status becomes SQA review.
4. **Given** any decision, **When** the save fails at any of its write steps (a forced failure in a
   test), **Then** no decision, signature, audit event or posting message is saved, the case keeps
   its status and version, and the analyst sees an error message with nothing lost from the form.
5. **Given** a saved decision, **When** the analyst reloads the case or the app restarts, **Then**
   the case shows the new status, the decision, the signer's name, the time and the meaning.
6. **Given** a case that is no longer awaiting a decision, **When** a decision is submitted for it,
   **Then** it is refused with a message and nothing is saved.

---

### User Story 3 - Two users cannot decide the same case (Priority: P1)

Two analysts open the same case at the same version. The first submits a decision and it is saved.
The second then submits. Their decision is refused, nothing from it is saved, and they see the
message from POC 12: the case was changed by someone else, refresh it. After refreshing they see
the first decision.

**Why this priority**: the tracker names this test explicitly (AD-23, NFR-026). Without it, two
people could release or reject the same lot.

**Independent Test**: open one case in two sessions, submit in both, and confirm exactly one
decision is stored. Repeat with two submissions sent at the same moment.

**Acceptance Scenarios**:

1. **Given** two sessions showing the same case at version N, **When** session A submits and then
   session B submits, **Then** A's decision is saved (version N+1) and B is refused with the
   conflict message. B's decision, signature, audit event and posting message are not saved.
2. **Given** two submissions for the same case and version sent at the same moment, **When** both
   are processed, **Then** exactly one succeeds and the other gets the conflict message. There is
   never a duplicate decision or posting message.
3. **Given** session B saw the conflict message, **When** it refreshes the case, **Then** it shows
   the current status, version and A's decision.

---

### User Story 4 - The case detail shows engine results synced from the governed catalog (Priority: P2)

Synthetic engine results (the inspection results per lot) are kept as a table in the governed data
catalog, as the real engine output will be. A synced copy of that table lives in the app database.
The case detail's results table reads from the synced copy. The app can read it but never change
it.

**Why this priority**: the tracker requires reading a synced table, and AD-07 makes synced read
models the source for list screens. It is P2 because the writable part (Stories 1–3) decides the
Phase 1 question on its own.

**Independent Test**: create the source table and its synced copy, open a case detail, and compare
its results with the source rows. Change one source row, let the sync run, and see the change in the
app.

**Acceptance Scenarios**:

1. **Given** the synced copy is in place, **When** the analyst opens a case detail, **Then** the
   results table shows that lot's rows from the synced copy, matching the source table.
2. **Given** a value in the source table changes, **When** the sync has run, **Then** the case
   detail shows the new value.
3. **Given** the synced copy, **When** the app attempts to change or delete a row in it, **Then**
   the change is refused.
4. **Given** the synced copy is missing or not yet filled, **When** the analyst opens a case detail,
   **Then** the page still opens and the results area says the results are not available yet.

---

### User Story 5 - Each test session starts from scripts and leaves nothing billed (Priority: P2)

An engineer starts a session with the scripted setup and ends it with the scripted teardown. The
teardown deletes the database instance and its synced table and stops the app compute. A check
then confirms nothing billed is left. The next session recreates everything from the scripts and
gets the same starting data.

**Why this priority**: the tracker and the constitution (Cost Discipline) require deleting the
database after each test, so creating it again must be routine. It also tests that the whole
schema can be rebuilt from migrations.

**Independent Test**: run setup → check → teardown → check, twice. The second setup gives the same
500 starting cases, and both teardown checks pass.

**Acceptance Scenarios**:

1. **Given** no database, **When** the setup script runs, **Then** it creates the instance, schema,
   seed data and synced table with no manual console steps (any admin-only step is listed in the
   plan).
2. **Given** a session is over, **When** the teardown script runs, **Then** the database instance
   and synced table are deleted, the app compute is stopped, and the teardown check confirms it.
3. **Given** a deleted instance, **When** the setup runs again, **Then** the same 500 starting cases
   exist (same seed) and no decisions from earlier sessions remain.

---

### Edge Cases

- **Stale version**: covered by Story 3. The conflict message names no other user and asks for a refresh.
- **Decision for a case that does not exist**: "Case not found", nothing saved.
- **Decision for a case not awaiting a decision**: for example already Posting or Rejected; refused with a message, nothing saved.
- **Invalid input**: no decision, a missing or short reason for Reject or SQA Review, or a reason over 1,000 characters. Blocked as in POC 12 and never saved.
- **Database unreachable**: for example the instance was deleted or is still starting. Pages show a clear "data service unavailable" error with Try again; the app does not crash, and the app's health check reports the database as unavailable.
- **Migration fails part-way**: the schema is left at the last completed version, never half-changed, and the setup stops with the error.
- **Setup run twice**: the second run does not create a second instance or duplicate the seed data.
- **Audit tampering**: attempts by the app to change or delete an audit event are refused.
- **Posting message duplicates**: each posting message has a unique key; saving the same message twice is refused.
- **No signed-in identity**: for example a local run without the workspace proxy. Decisions are refused, because a decision must record who made it.
- **Synced copy behind the source**: the app shows what the copy holds. Freshness is not measured in this POC.

## Requirements *(mandatory)*

### Functional Requirements

**Database and schema**

- **FR-001**: A scripted setup MUST create the app database at the smallest available size, in the
  sandbox workspace, defined as code with the existing app bundle (or documented in the plan if the
  bundle cannot define it).
- **FR-002**: The schema MUST be created and changed only by versioned migrations kept in the
  repository. Applying them to an empty database MUST give the full schema. Re-applying them MUST
  change nothing.
- **FR-003**: The POC MUST include at least one follow-up migration applied to a populated database,
  to show that existing cases and decisions are kept.
- **FR-004**: A seeding step MUST load the 500 synthetic cases from the POC 12 generator (same seed,
  same case IDs and values) into the database. Re-running it MUST NOT create duplicates.

**Reading cases (adapter)**

- **FR-005**: The app MUST read cases through the existing case-source adapter. A database-backed
  source MUST provide the same operations as the POC 12 synthetic source (list with paging, sorting
  and filters; summary counts; facets; detail), with the same results for the same data.
- **FR-006**: Which source the app uses MUST be a configuration setting. The synthetic source MUST
  remain available for local development and front-end tests, and those MUST NOT need a database.
- **FR-007**: The Home, worklist and case detail pages MUST work unchanged on the database source.
  The only visible change is that decisions are now saved.

**Saving decisions**

- **FR-008**: Submitting a valid decision MUST save all its records in one all-or-nothing unit:
  - **Approve**: decision + signature record + audit event + SAP posting message; case status
    Awaiting decision → Posting.
  - **Reject**: decision with reason + signature record + audit event; case status Awaiting
    decision → Rejected.
  - **Send to SQA Review**: decision with reason + audit event; case status Awaiting decision →
    SQA review.

  In every case the case version MUST go up by one.
- **FR-009**: If any part of the save fails, nothing from that submission MUST be stored and the case
  MUST keep its status and version. The POC MUST include a way, available only in tests, to force a
  failure at each write step and show this.
- **FR-010**: Every saved decision, signature record and audit event MUST record the signed-in
  user's identity from workspace sign-in, not the app's own identity, plus a UTC timestamp.
- **FR-011**: The signature record MUST store the signer's identity and printed name, the time, the
  meaning (for example "Approved for release"), what was signed (case and decision), a fingerprint
  of the signed content, and the authentication method used. In this POC the method is the existing
  workspace session; fresh re-authentication is POC 6.
- **FR-012**: The SAP posting message MUST be stored with a unique message key, the case, the
  message type (usage decision), the payload, the user identity and the status "pending". Nothing is
  sent to SAP in this POC; sending and retries are POC 4.
- **FR-013**: The audit event MUST store the event type, the case, the user, the time, the values
  before and after (status and version), and the reason when one was given. Audit events MUST be
  insert-only: the app MUST NOT be able to change or delete them.
- **FR-014**: A decision MUST be refused, with nothing saved, when the case does not exist, is not
  awaiting a decision, or the input fails the POC 12 validation rules.
- **FR-015**: The decision confirmation MUST say the decision was saved; POC 12's "preview only"
  wording is removed for the database source. After a reload, the case detail MUST show the
  latest decision with the signer's name, the time (local time with zone) and the meaning.

**Version lock**

- **FR-016**: Every decision MUST carry the case version the user saw. If it no longer matches the
  stored version, the decision MUST be refused with the existing conflict message and the current
  version, and nothing from it saved.
- **FR-017**: When two decisions for the same case and version are processed at the same time,
  exactly one MUST succeed. Duplicate decisions or posting messages MUST be impossible.

**Synced engine results**

- **FR-018**: A seeded, synthetic engine-results table MUST be created in the governed data catalog,
  with the inspection results per lot that the case detail shows. A synced copy of it MUST be set up
  in the app database.
- **FR-019**: The case detail's results MUST be read from the synced copy when the database source
  is used. The app MUST have read-only access to the synced copy.
- **FR-020**: If the synced copy is missing or empty for a lot, the case detail MUST still open and
  say the results are not available yet.

**Session lifecycle and safety**

- **FR-021**: A scripted teardown MUST delete the database instance and its synced copy and stop the
  app compute. A scripted check MUST confirm that no database instance or synced copy from this POC
  is left and that app compute is stopped.
- **FR-022**: Credentials for the database MUST NOT be stored in the repository or evidence. The app
  connects with its workspace identity and short-lived credentials only.
- **FR-023**: The app's health check MUST report whether the database is reachable. When it is not reachable,
  pages MUST show a clear error with Try again rather than failing silently.
- **FR-024**: A scripted verification MUST check the pass/fail criteria below on the deployed app
  and write evidence to the feature's evidence folder. It MUST include the POC 1 and POC 12
  functional checks, but not their timing or accessibility checks.

### Key Entities *(include if feature involves data)*

- **Release case**: one inspection lot awaiting release. It has the same fields as in POC 12
  (lot, material, vendor, plant, PO, batch, bucket, status, dates) plus a version number that
  goes up with every saved decision. It is owned by the app database.
- **Decision**: what the user decided for a case: approve, reject or SQA review. It records the
  reason (if any), the user, the time, the case version it applies to, and its signature record
  (for approve and reject).
- **Signature record**: who signed, their printed name, when, the meaning, what was signed, a
  fingerprint of the signed content, and the authentication method. It is linked to one decision.
- **Audit event**: an insert-only record of a change: type, case, user, time, before and after
  values, and reason.
- **SAP posting message**: a queued message to SAP (outbox). It has a unique key, case, type,
  payload, user identity and status (pending in this POC). Sending is POC 4.
- **Engine result (synced, read-only)**: the inspection results per lot (characteristic, value,
  limits, pass/fail). The source is the governed catalog; the copy is in the app database.
- **Schema version**: the record of which migrations have been applied.

## Success Criteria *(mandatory)*

### Measurable Outcomes

Functional outcomes only; no speed, volume or accessibility targets (Scope note above).

- **SC-001**: One scripted setup, with 0 manual console steps beyond documented admin steps, creates
  the database and builds the full schema from empty. The 3 pages (Home, worklist, case detail) then
  show database rows. Home total = 500, and worklist totals match the Home counts for 7 out of 7
  statuses.
- **SC-002**: Re-applying the migrations changes 0 objects. A follow-up migration on a populated
  database keeps 500 out of 500 cases and 100% of saved decisions.
- **SC-003**: For 100% of the valid test decisions (at least 2 of each type), exactly the expected
  records are saved: 4 for Approve, 3 for Reject, 2 for SQA Review. The case status and version
  change as specified, and the records carry the signed-in user.
- **SC-004**: In 100% of the forced-failure tests (one per write step, for each decision type that
  includes that step), 0 records are saved and the case keeps its status and version.
- **SC-005**: In 10 out of 10 same-version double submissions (sequential and simultaneous), exactly
  1 decision is saved and the other user sees the conflict message. There are 0 duplicate decisions
  or posting messages.
- **SC-006**: 100% of saved decisions are still shown after a page reload and after an app restart.
- **SC-007**: 100% of attempts by the app to change or delete an audit event or a synced engine
  result are refused.
- **SC-008**: The case detail's results match the source table rows for 100% of the checked lots.
  A changed source value appears in the app after a sync.
- **SC-009**: POC 1 checks V1–V8 and the POC 12 functional checks (deep links, counts, paging,
  decision validation) still pass with the database source.
- **SC-010**: After every test session, 0 database instances or synced copies from this POC remain
  and app compute is stopped, confirmed by the teardown check. A second setup → teardown cycle
  passes the same way.

## Assumptions

- **Region and rights**: Lakebase is available in the sandbox workspace's region (East US), and the
  team can create the smallest instance and a synced table without admin rights. If not, it is the
  tracker's admin-help item and is flagged in the plan; the fallback is a separate managed Postgres
  database (tracker).
- **Catalog access**: the team can create a schema and table for synthetic engine results in a
  catalog it can write to in the sandbox.
- **Delete, not stop**: the database instance is deleted after each session (tracker and
  constitution). All data is rebuilt by the scripts each session; nothing needs to survive between
  sessions.
- **Signature**: the signature record uses the existing workspace sign-in as its authentication
  method. Forcing a fresh sign-in at signing is POC 6 (AD-16, OD-03). The record structure follows
  the architecture workbook's draft data model so POC 6 can reuse it.
- **SAP queue**: messages are only stored (status pending). Sending, retries, the dead letter and
  idempotent posting are POC 4.
- **Audit trail**: insert-only is in scope. Hash chaining (AD-17) and the daily export to the catalog
  are out of scope and noted for the real build.
- **Access rules**: all signed-in users can see all cases. Per-user and per-plant restrictions are
  POC 3.
- **Data**: synthetic only (constitution II). Cases come from the POC 12 generator (seed 20261130).
  Engine results are generated by a seeded script for the same lots.
- **Identity in records**: users are identified by their workspace identity. Evidence shows masked
  emails only.
- **Performance**: out of scope by team decision (2026-12-01). The smallest size is used, and no
  timing or volume targets are set.
- **Sandbox limits**: the sandbox cannot prove ELC's own sign-in path, the real SAP route, ELC's
  network or production volumes (tracker); none of these are claimed.
