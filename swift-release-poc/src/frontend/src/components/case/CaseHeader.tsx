import type { CaseDetail } from "@/client/types.gen";
import { StatusBadge } from "@/components/worklist/StatusBadge";
import { formatLocalWithZone } from "@/lib/format";
import { BUCKET_LABELS } from "@/lib/labels";

/** data-model.md ReleaseCase fields as a description list. */
export function CaseHeader({ c }: { c: CaseDetail }) {
  const rows: [string, string][] = [
    ["Material", c.material],
    ["Vendor", c.vendor],
    ["Plant", c.plant],
    ["PO", c.po_number ?? "—"],
    ["Batch", c.sap_batch ?? "—"],
    ["Bucket", BUCKET_LABELS[c.bucket]],
    ["Created", formatLocalWithZone(c.created_at)],
    ["Version", String(c.version)],
  ];
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Inspection lot {c.inspection_lot}</h1>
        <StatusBadge status={c.status} />
      </div>
      <dl className="bg-card grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border p-4 text-sm md:grid-cols-4">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="truncate font-medium" title={v}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
