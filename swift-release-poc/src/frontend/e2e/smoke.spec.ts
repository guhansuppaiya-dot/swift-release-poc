import fs from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { baseHost, EVIDENCE_DIR, utcStamp, waitRowsReady, writeEvidence } from "./evidence";

// Smoke walkthrough through all pages (spec FR-028, SC-007) + screenshots per page and theme.
const SCREENS = path.join(EVIDENCE_DIR, "screens");

async function shoot(page: Page, name: string) {
  fs.mkdirSync(SCREENS, { recursive: true });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme }); // default theme is "system"
    await expect(page.locator("html")).toHaveClass(scheme === "dark" ? /dark/ : /^(?!.*dark)/);
    await page.screenshot({
      path: path.join(SCREENS, `${name}-${scheme}.png`),
      fullPage: true,
      // FR-031: the signed-in name is masked in evidence screenshots.
      mask: [page.getByTestId("user-menu")],
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("walkthrough: Home -> worklist -> case -> decision, deep links", async ({ page, baseURL }) => {
  const steps: { name: string; ms: number }[] = [];
  let status = "failed";
  const step = async (name: string, fn: () => Promise<void>) => {
    const t0 = Date.now();
    await fn();
    steps.push({ name, ms: Date.now() - t0 });
  };
  try {
    await step("home", async () => {
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Release overview" })).toBeVisible();
      await expect(page.getByRole("link", { name: /^Posted: \d+ cases$/ })).toBeVisible();
      await shoot(page, "home");
    });

    let postedCount = 0;
    let key: string | null = null;
    await step("home-card-to-worklist", async () => {
      const card = page.getByRole("link", { name: /^Posted: \d+ cases$/ });
      postedCount = Number((await card.getAttribute("aria-label"))!.match(/(\d+) cases/)![1]);
      await card.click();
      await expect(page).toHaveURL(/\/worklist\?status=posted$/);
      key = await waitRowsReady(page, null);
      await expect(page.getByText(`${postedCount} cases`, { exact: true })).toBeVisible();
    });

    await step("worklist-next-page", async () => {
      await page.getByRole("button", { name: "Next page" }).click();
      key = await waitRowsReady(page, key);
      await expect(page).toHaveURL(/page=2/);
    });

    await step("worklist-sort-material", async () => {
      await page.locator(".ag-header-cell", { hasText: "Material" }).click();
      key = await waitRowsReady(page, key);
      await expect(page).toHaveURL(/sort=material/);
    });

    await step("worklist-filter-plant", async () => {
      const plant = page.getByLabel("Plant");
      const value = await plant.locator("option").nth(1).getAttribute("value");
      await plant.selectOption(value!);
      key = await waitRowsReady(page, key);
      await expect(page).toHaveURL(new RegExp(`plant=${value}`));
      await expect(page).not.toHaveURL(/page=2/);
      await shoot(page, "worklist");
    });

    await step("row-to-detail", async () => {
      await page.locator(".ag-center-cols-container .ag-row").first().click();
      await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
      await expect(page.getByRole("heading", { name: /^Inspection lot \d+$/ })).toBeVisible();
      await expect(page.getByRole("table")).toBeVisible();
      await shoot(page, "case");
    });

    await step("decision-validation-and-preview", async () => {
      await page.getByRole("button", { name: "Submit decision" }).click();
      await expect(page.getByText("Choose a decision.")).toBeVisible();
      await page.getByRole("radio", { name: "Reject" }).click();
      await page.getByRole("textbox", { name: "Reason" }).fill("short");
      await page.getByRole("button", { name: "Submit decision" }).click();
      await expect(page.getByText(/at least 10 characters/)).toBeVisible();
      await page.getByRole("radio", { name: "Approve" }).click();
      await page.getByRole("button", { name: "Submit decision" }).click();
      await expect(page.getByRole("status").filter({ hasText: "(preview, not recorded)" })).toBeVisible();
    });

    await step("deep-link-worklist", async () => {
      await page.goto("/worklist?status=posted&page=2");
      await waitRowsReady(page, null);
      await expect(page.getByText(/^Page 2 of \d+$/)).toBeVisible();
    });

    await step("deep-link-not-found", async () => {
      await page.goto("/nope");
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    });
    status = "passed";
  } finally {
    writeEvidence(`e2e-${utcStamp()}.json`, {
      status,
      base_host: baseHost(baseURL),
      browser: "chromium",
      steps,
      total_ms: steps.reduce((a, s) => a + s.ms, 0),
    });
  }
});
