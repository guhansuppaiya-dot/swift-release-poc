import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";

/** specs/002-frontend-foundation/evidence (contracts/verify-cli.md "Browser evidence producers"). */
export const EVIDENCE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../specs/002-frontend-foundation/evidence");

export function utcStamp(): string {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

export function writeEvidence(name: string, data: unknown): string {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const file = path.join(EVIDENCE_DIR, name);
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  return file;
}

/** Host only: never the token, never a full URL with query. */
export function baseHost(baseURL: string | undefined): string {
  try {
    return new URL(baseURL ?? "").host;
  } catch {
    return "unknown";
  }
}

export const READY = '[data-testid="worklist-rows-ready"]';

/** Wait until the grid shows rows for a query key different from `previous`. */
export async function waitRowsReady(page: Page, previous: string | null, timeout = 15_000): Promise<string> {
  const handle = await page.waitForFunction(
    ({ sel, prev }) => {
      const key = document.querySelector(sel)?.getAttribute("data-query-key");
      return key && key !== prev ? key : null;
    },
    { sel: READY, prev: previous },
    { timeout },
  );
  return (await handle.jsonValue()) as string;
}
