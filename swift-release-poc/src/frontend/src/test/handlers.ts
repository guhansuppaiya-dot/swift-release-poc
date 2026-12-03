import { delay, HttpResponse, http } from "@/test/mockHttp";
import type { ReleaseCase } from "@/client/types.gen";
import { STATUS_ORDER } from "@/lib/labels";
import { CASES, detailOf, FACETS, summary, USER } from "@/test/fixtures";

/** Every request the simulated back end received (tests assert on params). */
export const requests: { method: string; path: string; params: Record<string, string>; body?: unknown }[] = [];

function record(request: Request, body?: unknown) {
  const url = new URL(request.url);
  requests.push({
    method: request.method,
    path: url.pathname,
    params: Object.fromEntries(url.searchParams),
    body,
  });
}

const SORTABLE = new Set([
  "inspection_lot", "material", "vendor", "plant", "po_number", "sap_batch", "bucket", "status", "created_at",
]);

function sortValue(c: ReleaseCase, field: string): string | number {
  if (field === "status") return STATUS_ORDER.indexOf(c.status);
  const v = c[field as keyof ReleaseCase];
  return v === null || v === undefined ? "￿" : String(v);
}

export const handlers = [
  http.get("/api/me", ({ request }) => {
    record(request);
    return HttpResponse.json(USER);
  }),
  http.get("/api/secret-status", ({ request }) => {
    record(request);
    return HttpResponse.json({ available: true, scope: "swift-poc-guhan", key: "demo-key" });
  }),
  http.get("/api/cases/summary", ({ request }) => {
    record(request);
    return HttpResponse.json(summary());
  }),
  http.get("/api/cases/facets", ({ request }) => {
    record(request);
    return HttpResponse.json(FACETS);
  }),
  http.get("/api/cases", ({ request }) => {
    record(request);
    const p = new URL(request.url).searchParams;
    const page = Number(p.get("page") ?? 1);
    const size = Number(p.get("page_size") ?? 50);
    const sort = p.get("sort") ?? "created_at";
    const order = p.get("order") ?? "desc";
    if (![25, 50, 100].includes(size) || !SORTABLE.has(sort) || page < 1) {
      return HttpResponse.json({ detail: [{ msg: "invalid" }] }, { status: 422 });
    }
    let rows = CASES.filter(
      (c) =>
        (!p.get("status") || c.status === p.get("status")) &&
        (!p.get("bucket") || c.bucket === p.get("bucket")) &&
        (!p.get("plant") || c.plant === p.get("plant")) &&
        (!p.get("vendor") || c.vendor === p.get("vendor")),
    );
    const q = p.get("q")?.toLowerCase();
    if (q) {
      rows = rows.filter((c) =>
        [c.inspection_lot, c.material, c.po_number ?? ""].some((v) => v.toLowerCase().includes(q)),
      );
    }
    rows = [...rows].sort((a, b) => {
      const x = sortValue(a, sort);
      const y = sortValue(b, sort);
      const cmp = x < y ? -1 : x > y ? 1 : a.inspection_lot.localeCompare(b.inspection_lot);
      return order === "asc" ? cmp : -cmp;
    });
    const last = Math.max(1, Math.ceil(rows.length / size));
    const served = Math.min(page, last);
    return HttpResponse.json({
      items: rows.slice((served - 1) * size, served * size),
      total: rows.length,
      page: served,
      page_size: size,
    });
  }),
  http.get("/api/cases/:caseId", ({ request, params }) => {
    record(request);
    const c = CASES.find((x) => x.case_id === params.caseId);
    if (!c) return HttpResponse.json({ detail: "Case not found" }, { status: 404 });
    return HttpResponse.json(detailOf(c));
  }),
  http.post("/api/cases/:caseId/decision", async ({ request, params }) => {
    const body = (await request.json()) as { decision?: string; reason?: string | null; version?: number };
    record(request, body);
    await delay(20);
    const c = CASES.find((x) => x.case_id === params.caseId);
    if (!c) return HttpResponse.json({ detail: "Case not found" }, { status: 404 });
    if (!body.decision) return HttpResponse.json({ detail: [{ msg: "Field required" }] }, { status: 422 });
    if (body.version !== c.version) {
      return HttpResponse.json(
        { detail: "Case has changed; refresh to continue", current_version: c.version },
        { status: 409 },
      );
    }
    return HttpResponse.json(
      {
        case_id: c.case_id,
        inspection_lot: c.inspection_lot,
        decision: body.decision,
        received_at_utc: "2026-11-30T10:00:00Z",
        preview: true,
      },
      { status: 202 },
    );
  }),
];

/** Variants used by individual tests via `server.use(...)`. */
export const meUnauthorized = http.get("/api/me", () =>
  HttpResponse.json({ detail: "No forwarded user identity" }, { status: 401 }),
);
export const meServerError = http.get("/api/me", () =>
  HttpResponse.json({ detail: "boom" }, { status: 500 }),
);
