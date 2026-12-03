# Data Model: POC 12 – Frontend Foundation

All data is synthetic, generated in memory by `MockCaseSource` (research R6). Nothing is stored.
Times are UTC on the wire (ISO 8601 with `Z`) and shown in the browser's local time zone (AD-24).
Field names mirror `release_case` in the architecture workbook's draft data model.

## Enumerations

| Name | Values | Source |
|---|---|---|
| `CaseStatus` | `awaiting_decision`, `sqa_review`, `awaiting_signature`, `posting`, `posted`, `posting_failed`, `rejected` | State machine (user-visible states; `new` and `final_check` excluded, spec Key Entities) |
| `Bucket` | `release`, `exception`, `sqa_review` | `release_case.bucket` |
| `Decision` | `approve`, `reject`, `sqa_review` | Spec FR-015 |
| `SortField` | `inspection_lot`, `material`, `vendor`, `plant`, `po_number`, `sap_batch`, `bucket`, `status`, `created_at` | Spec FR-009 (any visible column) |
| `SortOrder` | `asc`, `desc` | |

Display labels (frontend only): `awaiting_decision` → "Awaiting decision",
`sqa_review` → "SQA Review", `awaiting_signature` → "Awaiting signature", `posting` → "Posting",
`posted` → "Posted", `posting_failed` → "Posting failed", `rejected` → "Rejected".

## ReleaseCase (list row)

| Field | Type | Rules |
|---|---|---|
| `case_id` | UUID string | UUIDv5 of `inspection_lot` (stable deep link) |
| `inspection_lot` | string | `89` + 10 digits, unique |
| `material` | string | `SKU-` + 5 digits |
| `vendor` | string | From a fixed list of ~25 fictitious vendor names (up to 60 chars, for truncation testing) |
| `plant` | string | `PLT-01` … `PLT-06` |
| `po_number` | string \| null | `45` + 8 digits; ~5% null |
| `sap_batch` | string \| null | 10 alphanumerics; ~5% null |
| `bucket` | `Bucket` | |
| `status` | `CaseStatus` | |
| `version` | int ≥ 1 | Optimistic-lock token (AD-23) |
| `created_at` | datetime (UTC) | Within the last 90 days of the fixed reference date 2026-11-30 |
| `updated_at` | datetime (UTC) | ≥ `created_at` |

**Distribution** (fixed seed `20261130`, 500 cases): every status ≥ 20 cases, every bucket
≥ 50 cases, every plant ≥ 40 cases. `bucket = sqa_review` iff `status = sqa_review`.

## CaseDetail

`ReleaseCase` plus:

| Field | Type | Rules |
|---|---|---|
| `results` | `InspectionResult[]` | 3–8 per case |

## InspectionResult

| Field | Type | Rules |
|---|---|---|
| `characteristic` | string | From: pH, Viscosity, Specific gravity, Colour (ΔE), Odour score, Total microbial count |
| `lower_limit` | number \| null | Null for one-sided limits |
| `upper_limit` | number \| null | |
| `value` | number | |
| `unit` | string | e.g. `pH`, `mPa·s`, `g/mL`, `ΔE`, `score`, `CFU/g` |
| `passed` | bool | `lower ≤ value ≤ upper` (open bounds ignored) |

Cases in `posting_failed` / `rejected` have at least one failed result. Others are mostly passing.

## CasePage (list response)

| Field | Type | Rules |
|---|---|---|
| `items` | `ReleaseCase[]` | Length ≤ `page_size` |
| `total` | int | Count after filters |
| `page` | int ≥ 1 | Clamped to the last page if larger (edge case "paging past the end") |
| `page_size` | int | One of 25, 50, 100 (default 50) |

## CaseQuery (list request; also the worklist URL search params)

| Param | Type | Default | Rules |
|---|---|---|---|
| `page` | int | 1 | ≥ 1 |
| `page_size` | int | 50 | ∈ {25, 50, 100} |
| `sort` | `SortField` | `created_at` | |
| `order` | `SortOrder` | `desc` | |
| `status` | `CaseStatus` | — | Optional |
| `bucket` | `Bucket` | — | Optional |
| `plant` | string | — | Optional, exact match |
| `vendor` | string | — | Optional, exact match |
| `q` | string | — | Optional, 1–50 chars, case-insensitive substring of inspection lot, material or PO |

The API rejects invalid values with 422. The **frontend** search schema uses `.catch()` defaults,
so an invalid URL value is dropped and the URL is rewritten (spec edge case).

## CaseSummary

| Field | Type | Rules |
|---|---|---|
| `total` | int | = 500 |
| `by_status` | `{status: CaseStatus, count: int}[]` | All 7 statuses in state-machine order, including zero counts; sum = `total` |

## CaseFacets

| Field | Type | Rules |
|---|---|---|
| `plants` | string[] | Sorted, distinct |
| `vendors` | string[] | Sorted, distinct |
| `statuses` | `CaseStatus[]` | Fixed order |
| `buckets` | `Bucket[]` | Fixed order |

## DecisionRequest (not stored)

| Field | Type | Rules |
|---|---|---|
| `decision` | `Decision` | Required |
| `reason` | string \| null | Required, 10–1,000 chars (trimmed), when `decision ∈ {reject, sqa_review}`. Optional (≤ 1,000) for approve |
| `version` | int | Must equal the case's current `version`, else 409 |

## DecisionAck (202 response)

| Field | Type | Rules |
|---|---|---|
| `case_id` | UUID | |
| `inspection_lot` | string | |
| `decision` | `Decision` | |
| `received_at_utc` | datetime | Server time |
| `preview` | const `true` | Always true: nothing recorded |

## VersionConflict (409 response)

`{detail: "Case has changed; refresh to continue", current_version: int}`

## UiPreferences (browser only, Zustand `persist`, key `swift-ui`)

| Field | Type | Default |
|---|---|---|
| `theme` | `light` \| `dark` \| `system` | `system` |
| `sidebarCollapsed` | bool | `false` |

Never sent to the server. If storage is blocked, the in-memory defaults are used.

## Existing POC 1 entities (unchanged)

`HealthStatus`, `UserIdentity`, `SecretStatus`, `ErrorResponse`: see
`specs/001-databricks-app-baseline/data-model.md`. Only `operation_id`s are added; they match the client function names (research R5).
