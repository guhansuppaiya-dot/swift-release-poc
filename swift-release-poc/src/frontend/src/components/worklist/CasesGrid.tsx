import {
  type ColumnDef,
  flexRender,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReleaseCase } from "@/client/types.gen";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/worklist/StatusBadge";
import { formatLocal } from "@/lib/format";
import { BUCKET_LABELS } from "@/lib/labels";

export type SortState = { sort: string; order: "asc" | "desc" } | null;

// Sorting only; the server sorts and pages (manualSorting), so no sorted row model is registered.
const features = tableFeatures({ rowSortingFeature });

type Meta = { minWidth: number; truncate?: boolean };
type Col = ColumnDef<typeof features, ReleaseCase> & { meta?: Meta };

const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

const COLUMNS: Col[] = [
  { accessorKey: "inspection_lot", header: "Inspection lot", meta: { minWidth: 140 } },
  { accessorKey: "material", header: "Material", meta: { minWidth: 110 } },
  { accessorKey: "vendor", header: "Vendor", meta: { minWidth: 180, truncate: true } },
  { accessorKey: "plant", header: "Plant", meta: { minWidth: 90 } },
  { accessorKey: "po_number", header: "PO", meta: { minWidth: 120 }, cell: (c) => dash(c.getValue()) },
  { accessorKey: "sap_batch", header: "Batch", meta: { minWidth: 120 }, cell: (c) => dash(c.getValue()) },
  {
    accessorKey: "bucket",
    header: "Bucket",
    meta: { minWidth: 110 },
    cell: (c) => {
      const v = c.getValue<ReleaseCase["bucket"] | null>();
      return v ? BUCKET_LABELS[v] : "";
    },
  },
  {
    accessorKey: "status",
    header: "Status",
    meta: { minWidth: 160 },
    cell: (c) => <StatusBadge status={c.getValue<ReleaseCase["status"]>()} />,
  },
  {
    accessorKey: "created_at",
    header: "Created",
    meta: { minWidth: 160 },
    cell: (c) => {
      const v = c.getValue<string | null>();
      return v ? formatLocal(v) : "";
    },
  },
];

/** Server-sorted, server-paged worklist table (TanStack Table, headless; styled with shadcn/ui). */
export function CasesGrid({
  rows,
  sort,
  readyKey,
  onSortChange,
  onOpen,
}: {
  rows: ReleaseCase[];
  sort: SortState;
  /** Query key of `rows`; published in `data-query-key` once the table has them (timing hook). */
  readyKey: string;
  onSortChange: (sort: SortState) => void;
  onOpen: (caseId: string) => void;
}) {
  const [renderedKey, setRenderedKey] = useState<string>("");
  const readyKeyRef = useRef(readyKey);
  readyKeyRef.current = readyKey;

  // The URL drives the sort indicator; the server does the sorting.
  const sorting: SortingState = sort ? [{ id: sort.sort, desc: sort.order === "desc" }] : [];

  const table = useTable({
    features,
    data: rows,
    columns: COLUMNS,
    getRowId: (r) => r.case_id,
    manualSorting: true,
    enableMultiSort: false,
    sortDescFirst: false, // asc -> desc -> none
    state: { sorting },
    onSortingChange: (updater: SortingState | ((old: SortingState) => SortingState)) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      const s = next[0];
      onSortChange(s ? { sort: s.id, order: s.desc ? "desc" : "asc" } : null);
    },
  });

  useEffect(() => {
    setRenderedKey(readyKeyRef.current);
  }, [rows]);

  return (
    <div
      data-testid="worklist-rows-ready"
      data-query-key={renderedKey}
      className="bg-card w-full overflow-x-auto rounded-lg border"
    >
      <Table role="grid" aria-label="Release cases">
        <TableHeader>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id}>
              {hg.headers.map((h) => {
                const dir = h.column.getIsSorted();
                const meta = (h.column.columnDef as Col).meta;
                return (
                  <TableHead
                    key={h.id}
                    style={{ minWidth: meta?.minWidth }}
                    aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"}
                  >
                    <button
                      type="button"
                      className="hover:text-foreground inline-flex items-center gap-1 font-medium"
                      onClick={h.column.getToggleSortingHandler()}
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {dir === "asc" ? (
                        <ArrowUp aria-hidden className="size-3.5" />
                      ) : dir === "desc" ? (
                        <ArrowDown aria-hidden className="size-3.5" />
                      ) : (
                        <ArrowUpDown aria-hidden className="size-3.5 opacity-40" />
                      )}
                    </button>
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={COLUMNS.length} className="text-muted-foreground h-16 text-center">
                No cases
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                data-row-index={row.index}
                tabIndex={0}
                className="cursor-pointer"
                onClick={() => onOpen(row.original.case_id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onOpen(row.original.case_id);
                }}
              >
                {row.getAllCells().map((cell) => {
                  const meta = (cell.column.columnDef as Col).meta;
                  return (
                    <TableCell
                      key={cell.id}
                      role="gridcell"
                      tabIndex={-1}
                      className={meta?.truncate ? "max-w-[18rem] truncate" : undefined}
                      title={meta?.truncate ? String(cell.getValue() ?? "") : undefined}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
