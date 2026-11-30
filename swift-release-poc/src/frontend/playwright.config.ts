import { defineConfig, devices } from "@playwright/test";

// POC 12 research R10. BASE_URL = deployed app URL or the local uvicorn build (default).
// The bearer token comes from the DATABRICKS_BEARER env var only and is never written anywhere.
const baseURL = process.env.BASE_URL ?? "http://localhost:8000";
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(baseURL);

const headers: Record<string, string> = {};
if (process.env.DATABRICKS_BEARER) {
  headers.Authorization = `Bearer ${process.env.DATABRICKS_BEARER}`;
}
if (isLocal) {
  // Synthetic identity: locally there is no Databricks proxy to forward the user.
  headers["X-Forwarded-Email"] = "qc.analyst@example.com";
  headers["X-Forwarded-Preferred-Username"] = "QC Analyst";
}

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    extraHTTPHeaders: headers,
    trace: "off",
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
