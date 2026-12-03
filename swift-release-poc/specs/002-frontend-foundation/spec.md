# Feature Specification: POC 12 – Frontend Foundation

**Feature Branch**: `002-frontend-foundation`

**Created**: 2026-11-30

**Status**: Draft

**Amended**: 2026-12-01 – frontend stack decision (constitution v1.1.0): the worklist table uses a free,
open-source headless table library instead of AG Grid; browser end-to-end and browser timing
automation are removed; front-end tests use an in-house simulated back end; the typed API client is
kept in the repo and maintained by hand (no generation step). User-visible behaviour is unchanged.
The **Input** line below is the original request, kept verbatim.

**Input**: User description: "POC 12 – Frontend foundation. Build the production frontend stack on the existing swift-hello Databricks App (React 19 + Vite + TS, Tailwind v4 + shadcn/ui, TanStack Router + TanStack Query + Zustand, axios with client generated via @hey-api/openapi-ts from FastAPI OpenAPI, AG Grid Community, React Hook Form + Zod, lucide-react, date-fns). Deliver an app shell (sidebar nav, top bar with signed-in user from /api/me, breadcrumbs, light/dark theme persisted in a Zustand store, error/loading/404 pages) and three pages: Home (KPI cards of release case counts by status), Release worklist (AG Grid with server-side paging/sort/filter over ~500 synthetic inspection lots from a mock FastAPI endpoint, row click opens detail), and Case detail /cases/$id (lot header, results table, decision form validated with Zod, submitted to a mock endpoint, no persistence). Synthetic data only, no database, no per-user data access rules (later POCs). Success: all three pages deployed via the existing bundle and scripts/deploy.sh, deep links work, worklist pages 500 rows in under 1 s per page, Lighthouse accessibility >= 90, frontend tests (Vitest + msw) plus one Playwright smoke test through all pages, backend coverage >= 80%, app stopped after each session."

## POC Context & Traceability

| Item | Value |
|---|---|
| Tracker | POC 12 "Frontend foundation". Added by the team on 2026-11-30; **not yet in** `docs/source/App POC tracker.xlsx` (add a row when the tracker is next updated) |
| Hypothesis | The chosen front-end stack (frontend matrix, AD-04) can deliver Swift Release's core screen patterns: app shell, KPI landing, large server-paged worklist and case detail with a validated decision form. It runs and deploys on the existing Databricks App with no new infrastructure |
| Pass means | All three pages work at the app URL after the standard one-step deploy, with the speed, accessibility and test targets below met |
| If it fails | Record which part of the stack failed (e.g. the table at volume, routing on the app URL) and the replacement choice. Hosting itself was proven by POC 1 |
| Builds on | POC 1 (`001-databricks-app-baseline`): app `swift-hello`, bundle, deploy/teardown/verify scripts, `/api/me`, `/api/health`, `/api/secret-status` |
| Architecture IDs exercised | AD-04 (React + TypeScript; the ADR names AG Grid, replaced on 2026-12-01 by a free headless table library: deviation flagged in plan.md), AD-21 (every source behind an adapter with a mock), AD-23 (optimistic locking: case version shown, conflict handling, mock only), AD-24 (UTC stored, local time shown), AD-26 / AD-31 (unit tests and coverage gate; the end-to-end smoke walkthrough is manual on the deployed app as of 2026-12-01), NFR-001 (persona navigation, drill-down, latest Chrome and Edge), NFR-024 (server-side paging) |
| Screens previewed | M-06 Release decision: release case queue (S6/S7) and case detail (S8), with synthetic data and no real decision effect |
| Architecture notes | AD-20: real KPI dashboards are embedded AI/BI dashboards (POC 11). The Home cards here are simple counts, not a dashboard substitute. NFR-001: the FRS recommends excluding WCAG; the accessibility target below is a POC quality bar, not a compliance claim |
| Outcome recording | PASS / FAIL / PARTIAL with evidence in `specs/002-frontend-foundation/evidence/` |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Navigate the app through a consistent shell (Priority: P1)

A QC analyst opens the Swift Release app URL. Every page sits in the same frame: a side navigation
with the main sections, a top bar showing who is signed in, and breadcrumbs that show where they
are. They can switch between light and dark appearance, and the app remembers the choice next time.
Unknown addresses show a friendly "page not found" page, failures show a clear error page with a
way back, and slow pages show a loading state rather than a blank screen.

**Why this priority**: Every later screen (CoA views, lineage, configuration) is built inside this
frame. Without it the other pages cannot be judged as a real app.

**Independent Test**: Deploy the shell with placeholder page bodies. Open the app URL and check the
side navigation, signed-in name, breadcrumbs, theme switch (kept after reload), the not-found page
for an unknown address, and the error page when the identity service fails.

**Acceptance Scenarios**:

1. **Given** a signed-in workspace user opens the app URL, **When** the page loads, **Then** the top
   bar shows their display name and a menu with their email and groups, with no extra login prompt.
2. **Given** the user is on any page, **When** they pick another section in the side navigation,
   **Then** that page opens without a full page reload, the active section is highlighted and the
   breadcrumbs update.
3. **Given** the user switches to dark appearance, **When** they reload the page or come back later
   in the same browser, **Then** the app opens in dark appearance.
4. **Given** the user enters an address that does not exist in the app, **When** the page loads,
   **Then** a "page not found" page appears inside the shell with a link to Home.
5. **Given** a page's data fails to load, **When** the error occurs, **Then** an error message with
   a "try again" action appears in place of the page content, and the navigation still works.
6. **Given** a narrow browser window (e.g. a laptop split screen), **When** the user collapses the
   side navigation, **Then** it shrinks to icons and the choice is remembered.

---

### User Story 2 - Find release cases in a large worklist (Priority: P1)

The QC analyst opens the Release worklist and sees a table of about 500 synthetic inspection lots:
inspection lot, material (SKU), vendor, plant, purchase order, batch, bucket, case status and
created date. They page through results, sort by any column, and filter by status, bucket, plant,
vendor or a text search. Each page of results appears in under a second. Clicking a row opens that
case's detail page. The page address keeps the current page, sort and filters, so the user can
share or bookmark that exact view.

**Why this priority**: The worklist is the main daily screen (M-06) and the riskiest part of the
stack: large data and server-side paging, using only free, open-source libraries.

**Independent Test**: With the shell in place, open the worklist and page through all results.
Sort and filter, and time each page change. Copy the address into a new tab and confirm the same
view opens. Click a row and confirm it navigates to that case's address.

**Acceptance Scenarios**:

1. **Given** the worklist opens, **When** results load, **Then** the first page of cases shows with
   the total count (about 500) and paging controls.
2. **Given** results are shown, **When** the user moves to another page, changes the sort or applies
   a filter, **Then** the new results appear in under 1 second and only the requested page is fetched.
3. **Given** filters and sort are applied, **When** the user copies the address into a new tab,
   **Then** the worklist opens with the same filters, sort and page.
4. **Given** a filter matches no cases, **When** results load, **Then** an empty-state message with
   a "clear filters" action is shown.
5. **Given** the user clicks a row, **When** navigation completes, **Then** the case detail page for
   that case opens, and "back" returns to the worklist with the same view.

---

### User Story 3 - Review a case and record a decision (Priority: P2)

From the worklist, the analyst opens a case. The page shows a header with the lot's key facts
(inspection lot, material, vendor, plant, PO, batch, status, bucket, created time in their local
time zone, case version). Below is a table of inspection results: characteristic, specification
limits, measured value, unit, and pass/fail. A decision form lets them choose **Approve**,
**Reject** or **Send to SQA Review**. Reject and SQA Review require a written reason. The form shows
errors next to the fields before it can be submitted. Submitting sends the decision to a mock
service, which confirms receipt. Nothing is saved and the case status does not change; the page
says this is a preview.

**Why this priority**: It proves the form and validation pattern used by every decision screen
(release, SQA, configuration). It depends on Stories 1 and 2 for navigation.

**Independent Test**: Open a case by its address directly. Check the header and results table.
Submit the form empty (errors shown), with Reject and no reason (error), then valid (confirmation
shown). Reload and confirm the case is unchanged.

**Acceptance Scenarios**:

1. **Given** a valid case address, **When** the page loads, **Then** the header and results table
   show that case's synthetic data, with times in the user's local time zone.
2. **Given** the decision form, **When** the user submits without choosing a decision, **Then** an
   error appears next to the decision field and nothing is sent.
3. **Given** the user chooses Reject or Send to SQA Review, **When** the reason is empty or shorter
   than 10 characters, **Then** an error appears next to the reason field and nothing is sent.
4. **Given** a valid decision, **When** the user submits, **Then** a confirmation message appears
   naming the case and decision. It states that this is a preview and nothing was recorded.
5. **Given** a case address whose identifier does not exist, **When** the page loads, **Then** a
   "case not found" message appears with a link back to the worklist.
6. **Given** the case version on the page is out of date, **When** the user submits, **Then** a
   message asks them to refresh the case (mock conflict, AD-23).

---

### User Story 4 - See case counts on the Home page (Priority: P3)

The analyst lands on Home and sees cards with the number of release cases in each of the 7 statuses
(Awaiting decision, SQA Review, Awaiting signature, Posting, Posted, Posting failed, Rejected), plus a
total. Clicking a card opens the worklist filtered to that status.

**Why this priority**: It completes the landing page and links Home to the worklist. It is small
once the worklist and data exist.

**Independent Test**: Open Home, compare card counts with the worklist's total per status filter,
and click a card to confirm the filtered worklist opens.

**Acceptance Scenarios**:

1. **Given** Home opens, **When** counts load, **Then** one card per status shows a count, and the
   counts add up to the total number of cases.
2. **Given** a status card, **When** the user clicks it, **Then** the worklist opens filtered to
   that status, with the same number of results as the card shows.
3. **Given** counts are loading, **When** the page renders, **Then** placeholder cards are shown
   instead of blank space.

---

### User Story 5 - Deploy and verify the new frontend with the existing process (Priority: P2)

An engineer deploys the new frontend with the same single deploy step used in POC 1, verifies all
three pages at the app URL, and stops the app afterwards. The POC 1 checks (identity, health,
secret status, job) still pass.

**Why this priority**: The POC is only proven when it runs on the Databricks App, not just locally.

**Independent Test**: From a clean checkout, run the standard deploy, open each page address
directly at the app URL, run the POC 1 verification plus the new automated checks, then stop
the app and confirm nothing is left running.

**Acceptance Scenarios**:

1. **Given** a clean checkout, **When** the engineer runs the standard one-step deploy, **Then** the
   app runs the new frontend at the same URL with no manual steps.
2. **Given** the deployed app, **When** each of the three page addresses (including a case address)
   is opened directly in a new browser tab, **Then** the correct page renders.
3. **Given** the deployed app, **When** the POC 1 verification runs, **Then** all its checks still
   pass.
4. **Given** the session ends, **When** the engineer runs the standard teardown, **Then** app
   compute is stopped and the check confirms it.

### Edge Cases

- **Identity service unavailable**: the shell still renders, the top bar shows "Unknown user" with an
  error hint, and pages that don't need identity keep working.
- **No forwarded identity (local run)**: the top bar shows "Not signed in through the workspace";
  pages still render with synthetic data so local development works.
- **Very long values** (vendor names, reasons up to 1,000 characters): text is truncated in the table
  with the full value on hover. The reason field limits input and shows a character count.
- **Paging past the end**: if the address asks for a page beyond the last (e.g. a stale bookmark),
  the worklist shows the last valid page.
- **Invalid filter or sort values in the address**: they are ignored, the default view is shown and
  the address is corrected.
- **Rapid filter typing**: only the latest request's results are shown. Earlier responses never
  overwrite newer ones.
- **Double submit of a decision**: the submit action is disabled while a submission is in progress.
- **Theme preference unavailable** (browser storage blocked): the app falls back to the operating
  system's appearance setting without errors.
- **Mock service slow** (for testing): loading states show after 300 ms and errors after a 10 s
  timeout, with a retry action.

## Requirements *(mandatory)*

### Functional Requirements

**App shell**

- **FR-001**: Every page MUST render inside a shared shell: a side navigation (Home, Release
  worklist), a top bar with the signed-in user, and breadcrumbs for the current location.
- **FR-002**: The top bar MUST show the signed-in user's display name from the forwarded workspace
  identity (POC 1 identity service), with email and groups available in a user menu.
- **FR-003**: Users MUST be able to switch between light, dark and system appearance. The choice
  MUST persist in the browser across reloads and sessions.
- **FR-004**: Users MUST be able to collapse and expand the side navigation, and the choice MUST
  persist.
- **FR-005**: The app MUST show a not-found page for unknown addresses, an error page with retry for
  failed data loads, and loading placeholders while data is fetched. Navigation MUST stay usable in
  all three cases.
- **FR-006**: Every page MUST have its own address that works when opened directly, bookmarked, or
  reloaded, including on the deployed app.

**Release worklist**

- **FR-007**: The worklist MUST list synthetic release cases with these columns: inspection lot,
  material (SKU), vendor, plant, purchase order, batch, bucket, case status, created time (local
  time zone).
- **FR-008**: Paging, sorting and filtering MUST happen on the server. The browser MUST request one
  page at a time and MUST NOT download the full data set.
- **FR-009**: Users MUST be able to sort by any visible column and filter by status, bucket, plant,
  vendor and a free-text search over inspection lot, material and PO.
- **FR-010**: The current page, page size, sort and filters MUST be reflected in the page address
  and restored from it.
- **FR-011**: Clicking a row MUST open that case's detail page. Returning MUST restore the previous
  worklist view.
- **FR-012**: An empty result MUST show an empty-state message with a "clear filters" action.

**Case detail and decision**

- **FR-013**: The case detail page MUST show a header with inspection lot, material, vendor, plant,
  PO, batch, status, bucket, created time (local time zone) and case version.
- **FR-014**: The case detail page MUST show the case's inspection results: characteristic, lower
  and upper specification limits, measured value, unit and pass/fail indicator.
- **FR-015**: The decision form MUST offer Approve, Reject and Send to SQA Review. Reject and Send
  to SQA Review MUST require a reason of 10–1,000 characters. Validation messages MUST appear next
  to the field before submission.
- **FR-016**: A valid submission MUST be sent to a mock decision service, which validates the same
  rules again on the server and returns an acknowledgement. Nothing is stored and the case status
  does not change. The confirmation MUST say it is a preview.
- **FR-017**: The mock decision service MUST reject a submission whose case version does not match
  the current one, and the page MUST ask the user to refresh (AD-23 pattern).
- **FR-018**: An unknown case identifier MUST show a "case not found" message with a link back to
  the worklist.

**Home**

- **FR-019**: Home MUST show one card per case status with its count, and a total. Counts MUST match
  the worklist results for the same status filter.
- **FR-020**: Clicking a status card MUST open the worklist filtered to that status.

**Data, contracts and platform**

- **FR-021**: All case data MUST be synthetic: about 500 cases, generated the same way every time
  (fixed seed), with realistic but fictitious lots, materials, vendors, plants and results, spread
  across all case statuses and buckets.
- **FR-022**: The case data MUST be served through a replaceable source adapter, so POC 2 can swap
  the mock for the real database without changing the pages (AD-21).
- **FR-023**: The front end MUST call the back end only through one typed client kept in the
  repository, whose request and response types match the back end's published API description.
  Any change to the back-end API MUST update the client in the same change; pages MUST NOT make
  requests outside the client. (Amended 2026-12-01: the client is maintained by hand, not
  generated.)
- **FR-024**: Existing POC 1 capabilities MUST keep working: identity, health, secret status, the
  job, and the POC 1 verification checks.
- **FR-025**: The app MUST be deployed with the existing POC 1 bundle and one-step deploy script, with
  no new workspace resources, and MUST be stopped after each test session.
- **FR-026**: No per-user data restrictions apply in this POC: every signed-in user with access to
  the app sees all synthetic cases. The page MUST NOT suggest that the data is real.

**Quality and evidence**

- **FR-027**: Automated front-end tests MUST cover the shell, worklist, case detail form validation
  and Home, using a simulated back end (no network).
- **FR-028**: The journey Home → worklist (page, sort, filter) → case detail → submit decision MUST
  be walked through manually on the deployed app, with a screenshot of each step stored as
  evidence. Automated browser end-to-end tests are out of scope (decision 2026-12-01); the same
  journey's steps are covered by the automated front-end tests of FR-027.
- **FR-029**: Back-end automated tests MUST keep line coverage at or above 80%.
- **FR-030**: An automated accessibility audit MUST be run on each of the three pages, and the
  scores stored as evidence.
- **FR-031**: Evidence (timings, accessibility scores, test results, screenshots of each page in
  light and dark appearance) MUST be stored in the feature's evidence folder, with no personal data
  beyond masked emails.

### Key Entities *(include if feature involves data)*

- **Release case (synthetic)**: one per inspection lot. Attributes: case identifier, inspection lot,
  material (SKU), vendor, plant, purchase order, batch, bucket (release / exception / sqa_review),
  status (Awaiting decision, SQA Review, Awaiting signature, Posting, Posted, Posting failed,
  Rejected, from the architecture state machine; the short-lived system states New and Final check
  are not used in the synthetic data), version, created and updated time
  (UTC). Mirrors `release_case` in the draft data model.
- **Inspection result (synthetic)**: belongs to one case. Attributes: characteristic name, lower and
  upper specification limit, measured value, unit, pass/fail.
- **Decision submission (not stored)**: case identifier, case version, decision (Approve / Reject /
  Send to SQA Review), reason. The acknowledgement includes the case, decision, a timestamp and a
  "preview: not recorded" flag.
- **Case status count**: status and number of cases. Used by Home.
- **UI preferences (browser only)**: appearance (light / dark / system) and side-navigation state.
  Never sent to the server.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After the standard one-step deploy, 3 out of 3 pages (Home, worklist, a case detail)
  load at the app URL when opened directly in a new tab. 0 manual setup steps beyond POC 1.
- **SC-002**: Over at least 20 timed worklist page, sort and filter requests on about 500 cases
  against the deployed app, 95% return the requested page within 1 second; in the manual
  walkthrough (FR-028) no page, sort or filter change shows a visible wait beyond 1 second.
- **SC-003**: The automated accessibility audit scores at least 90/100 on each of the 3 pages, in
  both light and dark appearance.
- **SC-004**: A first-time user can go from Home to a specific case (via a status card and the
  worklist filter) and submit a valid decision in under 60 seconds, without help.
- **SC-005**: 100% of the invalid decision submissions in the test scenarios (no decision, missing
  or short reason, stale version) are blocked with a message next to the problem, and 0 reach the
  mock service as valid decisions.
- **SC-006**: The appearance choice survives 5 out of 5 reloads and a browser restart.
- **SC-007**: All automated front-end tests pass, the manual walkthrough of FR-028 on the deployed
  app is completed and recorded as evidence, and back-end line coverage is at least 80%.
- **SC-008**: POC 1 verification still reports PASS for all its checks after the new frontend is
  deployed.
- **SC-009**: Within 10 minutes of each test session ending, app compute is stopped, confirmed by
  the teardown check.
- **SC-010**: Home card counts match the worklist totals per status in 100% of statuses.

## Assumptions

- **Users**: QC analysts are the persona for this preview. Persona-based navigation (NFR-001) is
  limited to one persona; role and plant restrictions are POC 3.
- **Pages**: Home, Release worklist and Case detail were chosen by the team. CoA views, lineage,
  configuration and dashboards are later POCs or the real build.
- **Branding**: no ELC brand guide is available yet. A neutral, professional theme is used with
  colour settings kept in one place so brand colours can be swapped later.
- **Table library**: a free, open-source table library is used, so no licence decision is needed
  (decision 2026-12-01 replaces AG Grid). Excel export stays out of scope (POC 8).
- **Browsers**: latest Chrome and Edge on desktop (NFR-001). Mobile layouts are out of scope;
  narrow-window behaviour is limited to the collapsible side navigation.
- **Data volume**: about 500 synthetic cases is enough to prove paging. Volume testing (100k rows,
  export) is POC 8.
- **Out of scope**: database and persistence (POC 2), per-user and plant access rules (POC 3), SAP
  posting (POC 4), e-signature (POC 6), Excel export and PDF viewer (POC 8), embedded dashboards
  (POC 11), bulk approval, and CI/CD.
- **Time zones**: case times are stored and served in UTC and shown in the browser's local time zone
  (AD-24).
- **Hosting**: the existing app `swift-hello`, its bundle and scripts from POC 1 are reused. POC 1's
  evidence is kept unchanged in its own folder.
- **Measurement**: worklist timing is measured as the deployed app's response time for each
  requested page, sort and filter (automated), plus the manual walkthrough for on-screen
  responsiveness. Automated in-browser timing is out of scope (decision 2026-12-01). The accessibility audit uses a standard automated audit tool's accessibility
  score.
