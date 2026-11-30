import { expect, type Page, test } from "@playwright/test";
import { baseHost, utcStamp, waitRowsReady, writeEvidence } from "./evidence";

// SC-002: user action -> rows for the new query rendered, 20 mixed worklist changes, p95 <= 1 s.
type Action = { name: string; run: (page: Page) => Promise<void> };

const header = (page: Page, text: string) => page.locator(".ag-header-cell", { hasText: text }).click();
async function select(page: Page, label: string, index: number): Promise<void> {
  const value = await page.getByLabel(label).locator("option").nth(index).getAttribute("value");
  await page.getByLabel(label).selectOption(value ?? "");
}
const search = (page: Page, value: string) =>
  page.getByRole("searchbox", { name: "Search lot, material or PO" }).fill(value);

const ACTIONS: Action[] = [
  { name: "next-page", run: (p) => p.getByRole("button", { name: "Next page" }).click() },
  { name: "next-page", run: (p) => p.getByRole("button", { name: "Next page" }).click() },
  { name: "previous-page", run: (p) => p.getByRole("button", { name: "Previous page" }).click() },
  { name: "sort-material-asc", run: (p) => header(p, "Material") },
  { name: "sort-material-desc", run: (p) => header(p, "Material") },
  { name: "sort-default", run: (p) => header(p, "Material") },
  { name: "filter-plant", run: (p) => select(p, "Plant", 2) },
  { name: "filter-plant-all", run: (p) => select(p, "Plant", 0) },
  { name: "filter-status", run: (p) => select(p, "Status", 1) },
  { name: "filter-status-all", run: (p) => select(p, "Status", 0) },
  { name: "search", run: (p) => search(p, "SKU") },
  { name: "search-clear", run: (p) => search(p, "") },
  { name: "page-size-100", run: async (p) => void (await p.getByRole("combobox", { name: "Rows per page" }).selectOption("100")) },
  { name: "page-size-25", run: async (p) => void (await p.getByRole("combobox", { name: "Rows per page" }).selectOption("25")) },
  { name: "last-page", run: (p) => p.getByRole("button", { name: "Last page" }).click() },
  { name: "first-page", run: (p) => p.getByRole("button", { name: "First page" }).click() },
  { name: "filter-bucket", run: (p) => select(p, "Bucket", 2) },
  { name: "filter-bucket-all", run: (p) => select(p, "Bucket", 0) },
  { name: "sort-vendor-asc", run: (p) => header(p, "Vendor") },
  { name: "sort-vendor-desc", run: (p) => header(p, "Vendor") },
];

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)]!;
}

test("worklist timing: 20 page/sort/filter/search changes", async ({ page, baseURL }) => {
  await page.goto("/worklist");
  let key = await waitRowsReady(page, null);
  const samples: { action: string; ms: number }[] = [];
  for (const action of ACTIONS) {
    const t0 = Date.now();
    await action.run(page);
    key = await waitRowsReady(page, key);
    samples.push({ action: action.name, ms: Date.now() - t0 });
  }
  const ms = samples.map((s) => s.ms).sort((a, b) => a - b);
  const result = {
    base_host: baseHost(baseURL),
    samples,
    count: samples.length,
    p50_ms: percentile(ms, 50),
    p95_ms: percentile(ms, 95),
    max_ms: ms.at(-1),
    threshold_ms: 1000,
    note: "search includes the 300 ms debounce",
  };
  writeEvidence(`worklist-timing-${utcStamp()}.json`, result);
  expect(samples).toHaveLength(20);
  expect(result.p95_ms).toBeLessThanOrEqual(1000);
});
