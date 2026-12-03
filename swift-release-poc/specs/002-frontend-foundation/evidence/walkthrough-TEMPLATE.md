# Manual Walkthrough – POC 12 Frontend Foundation

<!--
Template for spec FR-028 / SC-007 (research R10, contracts/verify-cli.md "Evidence producers").
Copy to `walkthrough-<UTC>.md` (e.g. walkthrough-20261201T100000Z.md), fill in every row, and
save the screenshots next to it in `screens/`. Delete this comment in the copy.

Rules:
- Run against the deployed app URL (or http://localhost:8000 if the proxy blocks it; say so below).
- Take each screenshot with the user menu CLOSED, so only the display name is visible.
  No tokens, full emails or other personal data in screenshots or notes.
- Screenshot names: `screens/<step>-<theme>.png`, theme = light | dark
  (e.g. `screens/03-worklist-sort-light.png`). Light is required for every step;
  dark is required for steps 01, 02, 06 and 12 (one per page type) and optional for the rest.
- "Visible wait > 1 s": y if the new content took noticeably longer than 1 second to show
  after your action (SC-002 on-screen check; P6 in verify_poc12.py is the measured check).
-->

| Field | Value |
|---|---|
| Date (UTC) | `YYYY-MM-DDTHH:MMZ` |
| Base URL host | `swift-hello-…azure.databricksapps.com` / `localhost:8000` |
| Build / deploy | `evidence/deploy.txt` timestamp or git commit `<sha>` |
| Browser | Chrome `<version>` / Edge `<version>` |
| Tester | display name only |
| Data | synthetic (MockCaseSource seed 20261130) |

## Steps

| # | Step | Expected | Result (pass/fail) | Visible wait > 1 s (y/n) | Screenshot(s) |
|---|---|---|---|---|---|
| 01 | Open the app URL (Home) | "Release overview" with 7 status cards + Total; signed-in name in the top bar | | | `screens/01-home-light.png`, `screens/01-home-dark.png` |
| 02 | Click the "Posted" card | Worklist opens with URL `status=posted`; "`<n>` cases" equals the card count (SC-010) | | | `screens/02-worklist-posted-light.png`, `screens/02-worklist-posted-dark.png` |
| 03 | Click "Next page" | Page 2 shown, "Page 2 of `<m>`", URL has `page=2` | | | `screens/03-worklist-next-light.png` |
| 04 | Click the "Material" column header | Rows sorted by Material ascending; header shows the up arrow; URL has `sort=material&order=asc`; page resets to 1 | | | `screens/04-worklist-sort-light.png` |
| 05 | Choose a Plant in the "Plant" filter | Only that plant's cases; count updates; URL has `plant=…`; page resets to 1 | | | `screens/05-worklist-filter-light.png` |
| 06 | Click the first row | Case detail opens at `/cases/<id>`; heading "Inspection lot …", header fields, results table | | | `screens/06-detail-light.png`, `screens/06-detail-dark.png` |
| 07 | Submit the decision form with nothing selected | Error next to "Decision"; nothing sent | | | `screens/07-submit-empty-light.png` |
| 08 | Choose Reject, type "short", submit | Error next to "Reason" (10–1,000 characters) | | | `screens/08-reject-short-light.png` |
| 09 | Choose Approve, submit | Preview confirmation ("Preview only: decisions are not recorded."); button disabled while sending | | | `screens/09-approve-preview-light.png` |
| 10 | Reload the case page | Status and version unchanged (nothing stored) | | | `screens/10-detail-reload-light.png` |
| 11 | Open `/worklist?status=posted&page=2` in a new tab | Worklist opens directly on that filter and page (deep link) | | | `screens/11-deeplink-worklist-light.png` |
| 12 | Open `/nope` | "Page not found" with "Go to Home" | | | `screens/12-not-found-light.png`, `screens/12-not-found-dark.png` |

## Result

| Item | Value |
|---|---|
| Steps passed | `__ / 12` |
| Steps with a visible wait > 1 s | `__` (list step numbers) |
| Overall (FR-028 / SC-007 walkthrough) | PASS / FAIL |

## Notes

- Anything unexpected (step, what happened, screenshot). Add real issues to `findings.md`.
