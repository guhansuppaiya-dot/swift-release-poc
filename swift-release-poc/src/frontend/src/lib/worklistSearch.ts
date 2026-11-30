import { z } from "zod";
import type { ListCasesData } from "@/client/types.gen";

/** data-model.md CaseQuery as worklist URL search params. Invalid values fall back to
 *  `undefined` (= default) so the URL can be rewritten (spec edge case). Defaults are omitted
 *  from the URL. */
export const SORT_FIELDS = [
  "inspection_lot",
  "material",
  "vendor",
  "plant",
  "po_number",
  "sap_batch",
  "bucket",
  "status",
  "created_at",
] as const;
export const STATUSES = [
  "awaiting_decision",
  "sqa_review",
  "awaiting_signature",
  "posting",
  "posted",
  "posting_failed",
  "rejected",
] as const;
export const BUCKETS = ["release", "exception", "sqa_review"] as const;
export const PAGE_SIZES = [25, 50, 100] as const;

export const DEFAULTS = { page: 1, page_size: 50, sort: "created_at", order: "desc" } as const;

const text = (max: number) =>
  z.coerce.string().trim().min(1).max(max).optional().catch(undefined);

export const worklistSearchSchema = z.object({
  page: z.coerce.number().int().min(2).optional().catch(undefined),
  page_size: z.coerce
    .number()
    .refine((n): n is 25 | 100 => n === 25 || n === 100)
    .optional()
    .catch(undefined),
  sort: z.enum(SORT_FIELDS).optional().catch(undefined),
  order: z.enum(["asc", "desc"]).optional().catch(undefined),
  status: z.enum(STATUSES).optional().catch(undefined),
  bucket: z.enum(BUCKETS).optional().catch(undefined),
  plant: text(20),
  vendor: text(80),
  q: text(50),
});

export type WorklistSearch = z.infer<typeof worklistSearchSchema>;
export type ApiQuery = NonNullable<ListCasesData["query"]>;

export function parseWorklistSearch(raw: unknown): WorklistSearch {
  const parsed = worklistSearchSchema.parse(raw ?? {});
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed)) if (v !== undefined) out[k] = v;
  // Keep URLs canonical: the default sort (created_at desc) is never written.
  if ((out.sort ?? DEFAULTS.sort) === DEFAULTS.sort && (out.order ?? DEFAULTS.order) === DEFAULTS.order) {
    delete out.sort;
    delete out.order;
  }
  return out as WorklistSearch;
}

/** Search params -> API query with all defaults filled in (stable TanStack Query key). */
export function toApiQuery(s: WorklistSearch): ApiQuery {
  const q: ApiQuery = {
    page: s.page ?? DEFAULTS.page,
    page_size: s.page_size ?? DEFAULTS.page_size,
    sort: s.sort ?? DEFAULTS.sort,
    order: s.order ?? DEFAULTS.order,
  };
  if (s.status) q.status = s.status;
  if (s.bucket) q.bucket = s.bucket;
  if (s.plant) q.plant = s.plant;
  if (s.vendor) q.vendor = s.vendor;
  if (s.q) q.q = s.q;
  return q;
}

/** Stable string for a query (timing hook `data-query-key`). */
export function queryKeyString(q: ApiQuery): string {
  return JSON.stringify(Object.entries(q).sort(([a], [b]) => a.localeCompare(b)));
}

export function hasFilters(s: WorklistSearch): boolean {
  return Boolean(s.status || s.bucket || s.plant || s.vendor || s.q);
}
