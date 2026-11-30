import type {
  Bucket,
  CaseDetail,
  CaseFacets,
  CaseStatus,
  CaseSummary,
  InspectionResult,
  ReleaseCase,
  UserIdentity,
} from "@/client/types.gen";
import { BUCKET_ORDER, STATUS_ORDER } from "@/lib/labels";

/** Small typed fixture set (60 cases across all statuses), built from generated types. */
const PLANTS = ["PLT-01", "PLT-02", "PLT-03"];
const VENDORS = [
  "Northwind Botanicals",
  "Bluebell Aromatics",
  "The Entirely Fictitious Cosmetic Raw Materials Company Ltd",
];

function uuid(i: number): string {
  return `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
}

export const CASES: ReleaseCase[] = Array.from({ length: 60 }, (_, i) => {
  const status: CaseStatus = STATUS_ORDER[i % STATUS_ORDER.length]!;
  const bucket: Bucket = status === "sqa_review" ? "sqa_review" : i % 3 === 0 ? "exception" : "release";
  const created = new Date(Date.UTC(2026, 10, 30) - i * 3_600_000 * 7).toISOString().replace(".000Z", "Z");
  return {
    case_id: uuid(i),
    inspection_lot: `89${String(1_000_000_000 + i * 7919).padStart(10, "0")}`,
    material: `SKU-${String(10_000 + ((i * 37) % 90_000)).padStart(5, "0")}`,
    vendor: VENDORS[i % VENDORS.length]!,
    plant: PLANTS[i % PLANTS.length]!,
    po_number: i % 10 === 9 ? null : `45${String(10_000_000 + i).padStart(8, "0")}`,
    sap_batch: i % 11 === 10 ? null : `B${String(i).padStart(9, "0")}`,
    bucket,
    status,
    version: (i % 4) + 1,
    created_at: created,
    updated_at: created,
  };
});

const RESULTS: InspectionResult[] = [
  { characteristic: "pH", lower_limit: 5, upper_limit: 7, value: 6.1, unit: "pH", passed: true },
  { characteristic: "Viscosity", lower_limit: 1500, upper_limit: 3500, value: 3900, unit: "mPa·s", passed: false },
  { characteristic: "Colour (ΔE)", lower_limit: null, upper_limit: 2, value: 1.2, unit: "ΔE", passed: true },
];

export function detailOf(c: ReleaseCase): CaseDetail {
  return { ...c, results: RESULTS };
}

export const FIRST = CASES[0]!;

export function summary(): CaseSummary {
  return {
    total: CASES.length,
    by_status: STATUS_ORDER.map((status) => ({
      status,
      count: CASES.filter((c) => c.status === status).length,
    })),
  };
}

export const FACETS: CaseFacets = {
  plants: [...PLANTS],
  vendors: [...VENDORS].sort(),
  statuses: [...STATUS_ORDER],
  buckets: [...BUCKET_ORDER],
};

export const USER: UserIdentity = {
  display_name: "QC Analyst",
  email: "qc.analyst@example.com",
  user_id: "1@1",
  groups: ["qc-analysts", "users"],
  groups_status: "ok",
  identity_source: "forwarded-user",
};
