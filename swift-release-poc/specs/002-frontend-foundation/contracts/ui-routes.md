# Contract: UI Routes, Shell and Store

What the pages expose to users and tests. Selectors use accessible roles and names (Testing
Library `getByRole`), so the tests and the accessibility goal (SC-003) agree.

## Routes

| Path | Page | Search params | Breadcrumb | Data (query options from `src/client`) |
|---|---|---|---|---|
| `/` | Home | — | Home | `getCaseSummaryOptions` |
| `/worklist` | Release worklist | `CaseQuery` (data-model.md); invalid values dropped via `.catch()` and URL rewritten | Home › Release worklist | `listCasesOptions(query)`, `getCaseFacetsOptions` |
| `/cases/$caseId` | Case detail | — | Home › Release worklist › `<inspection lot>` | `getCaseOptions({case_id})`, `submitDecisionMutation` |
| any other | Not found (inside shell) | — | Home › Not found | — |

Shell (root route): `getMeOptions` (top bar) and `getSecretStatusOptions` (user menu line).
All addresses must work when opened directly (server catch-all, POC 1 R7).

## Shell elements (accessible names)

| Element | Role / name | Behaviour |
|---|---|---|
| Skip link | link "Skip to content" | Focuses `main` |
| Side nav | `navigation` "Main" | Links "Home", "Release worklist"; active link has `aria-current="page"` |
| Collapse toggle | button "Collapse navigation" / "Expand navigation" | Toggles `sidebarCollapsed` (persisted) |
| Breadcrumbs | `navigation` "Breadcrumb" | Last item `aria-current="page"` |
| Theme toggle | button "Theme" → menu items "Light", "Dark", "System" | Sets `theme` (persisted). `<html class="dark">` follows |
| User menu | button with the user's display name | Menu shows email, groups, "Secret available: yes/no" |
| Identity states | top bar text | 401 → "Not signed in through the workspace"; error → "Unknown user" |
| Main | `main` | Receives focus after each route change |
| Not found | heading "Page not found" + link "Go to Home" | |
| Error | `alert` with message + button "Try again" | Resets the route error boundary |
| Loading | `status` "Loading…" skeletons | Shown after 300 ms (`pendingMs`) |

## Home

- Heading "Release overview". One card per status in state-machine order, each a **link** named
  "`<Status label>`: `<count>` cases" → `/worklist?status=<status>`. A "Total" card shows the total.
- Loading: 7 skeleton cards.

## Worklist

- Heading "Release worklist", count text "`<total>` cases".
- Filter bar:
  - comboboxes "Status", "Bucket", "Plant", "Vendor" (each with an "All" option);
  - searchbox "Search lot, material or PO" (300 ms debounce);
  - button "Clear filters".
- Table (TanStack Table v9 + shadcn `Table`): `<table role="grid" aria-label="Release cases">`.
  Columns Inspection lot, Material, Vendor, Plant, PO, Batch, Bucket, Status (badge), Created
  (local time). Each header is a button; a click cycles asc → desc → default and updates
  `sort`/`order`. The header cell carries `aria-sort` (`ascending` / `descending` / `none`).
- Data rows: `<tr data-row-index="<n>" tabindex="0">`; cells `role="gridcell"` (`tabindex="-1"`).
  Long vendor names are truncated with the full value in `title`. No rows → one row "No cases".
- Row click or Enter on a focused row (or a cell inside it) → `/cases/<case_id>`.
- Pager: buttons "First page", "Previous page", "Next page", "Last page", text
  "Page `<n>` of `<m>`", combobox "Rows per page" (25/50/100). Changing a filter resets `page` to 1.
- Empty: text "No cases match these filters" + button "Clear filters".
- `data-testid="worklist-rows-ready"` is set on the table wrapper with
  `data-query-key="<serialised query>"` when the rows for the current URL are rendered. The Vitest
  worklist tests wait on it; it also serves manual timing checks (SC-002 is measured by P6).

## Case detail

- Heading "Inspection lot `<inspection_lot>`" + status badge. A description list with Material,
  Vendor, Plant, PO, Batch, Bucket, Created (local time + zone abbreviation), Version.
- Table "Inspection results": Characteristic, Lower limit, Upper limit, Value, Unit, Result
  ("Pass" / "Fail" text + icon, not colour alone).
- Form "Record decision":
  - radio group "Decision" (Approve, Reject, Send to SQA Review);
  - textarea "Reason" (character counter "`<n>`/1000"; required for Reject and SQA Review);
  - button "Submit decision" (disabled while pending).
  - Notice text: "Preview only: decisions are not recorded."
- Outcomes:
  - 202 → `status` message "Decision `<label>` received for lot `<lot>` (preview, not recorded)".
  - 409 → `alert` "This case has changed. Refresh to continue." + button "Refresh case".
  - 422 / network error → `alert` with the error message.
- Unknown id (404) → heading "Case not found" + link "Back to worklist".

## Zustand store (`useUiStore`)

| State | Actions | Persisted |
|---|---|---|
| `theme: 'light' \| 'dark' \| 'system'` | `setTheme(t)` | yes (`swift-ui`) |
| `sidebarCollapsed: boolean` | `toggleSidebar()` | yes |

Derived (not stored): `resolvedTheme: 'light' | 'dark'` via the `useResolvedTheme()` hook (system
preference + listener). This drives the `html.dark` class (the table follows via the shadcn tokens).
