import {
  type CellKeyDownEvent,
  ClientSideRowModelModule,
  ColumnApiModule,
  type ColDef,
  colorSchemeDark,
  colorSchemeLight,
  type GridApi,
  ModuleRegistry,
  type SortChangedEvent,
  themeQuartz,
  TooltipModule,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReleaseCase } from "@/client/types.gen";
import { StatusBadge } from "@/components/worklist/StatusBadge";
import { formatLocal } from "@/lib/format";
import { BUCKET_LABELS } from "@/lib/labels";
import { useResolvedTheme } from "@/store/ui";

// Community modules only (AD-04; research R4). No Enterprise features are registered.
ModuleRegistry.registerModules([ClientSideRowModelModule, ColumnApiModule, TooltipModule]);

export type SortState = { sort: string; order: "asc" | "desc" } | null;

const noSort = () => 0; // the server sorts; the grid never re-orders rows locally

const COLUMNS: ColDef<ReleaseCase>[] = [
  { field: "inspection_lot", headerName: "Inspection lot", minWidth: 140 },
  { field: "material", headerName: "Material", minWidth: 110 },
  {
    field: "vendor",
    headerName: "Vendor",
    minWidth: 180,
    flex: 1,
    tooltipField: "vendor",
    cellClass: "truncate",
  },
  { field: "plant", headerName: "Plant", minWidth: 90 },
  { field: "po_number", headerName: "PO", minWidth: 120, valueFormatter: (p) => p.value ?? "—" },
  { field: "sap_batch", headerName: "Batch", minWidth: 120, valueFormatter: (p) => p.value ?? "—" },
  {
    field: "bucket",
    headerName: "Bucket",
    minWidth: 110,
    valueFormatter: (p) => (p.value ? BUCKET_LABELS[p.value as ReleaseCase["bucket"]] : ""),
  },
  {
    field: "status",
    headerName: "Status",
    minWidth: 160,
    cellRenderer: (p: { value: ReleaseCase["status"] }) => <StatusBadge status={p.value} />,
  },
  {
    field: "created_at",
    headerName: "Created",
    minWidth: 160,
    valueFormatter: (p) => (p.value ? formatLocal(p.value) : ""),
  },
];

export function CasesGrid({
  rows,
  sort,
  readyKey,
  onSortChange,
  onOpen,
}: {
  rows: ReleaseCase[];
  sort: SortState;
  /** Query key of `rows`; published in `data-query-key` once the grid has them (timing hook). */
  readyKey: string;
  onSortChange: (sort: SortState) => void;
  onOpen: (caseId: string) => void;
}) {
  const resolved = useResolvedTheme();
  const theme = useMemo(
    () => themeQuartz.withPart(resolved === "dark" ? colorSchemeDark : colorSchemeLight),
    [resolved],
  );
  const apiRef = useRef<GridApi<ReleaseCase> | null>(null);
  const [renderedKey, setRenderedKey] = useState<string>("");
  const readyKeyRef = useRef(readyKey);
  readyKeyRef.current = readyKey;

  const columnDefs = useMemo(
    () => COLUMNS.map((c) => ({ ...c, sortable: true, comparator: noSort })),
    [],
  );

  // The URL drives the sort indicator.
  useEffect(() => {
    apiRef.current?.applyColumnState({
      state: sort ? [{ colId: sort.sort, sort: sort.order }] : [],
      defaultState: { sort: null },
    });
  }, [sort]);

  const onSortChanged = (e: SortChangedEvent<ReleaseCase>) => {
    if (e.source === "api" || e.source === "gridOptionsUpdated") return;
    const col = e.api.getColumnState().find((c) => c.sort);
    onSortChange(col ? { sort: col.colId, order: col.sort as "asc" | "desc" } : null);
  };

  const onCellKeyDown = (e: CellKeyDownEvent<ReleaseCase>) => {
    if ((e.event as KeyboardEvent | undefined)?.key === "Enter" && e.data) onOpen(e.data.case_id);
  };

  return (
    <div data-testid="worklist-rows-ready" data-query-key={renderedKey} className="w-full">
      <AgGridReact<ReleaseCase>
        theme={theme}
        rowData={rows}
        columnDefs={columnDefs}
        getRowId={(p) => p.data.case_id}
        domLayout="autoHeight"
        suppressColumnVirtualisation
        suppressRowVirtualisation
        suppressMovableColumns
        sortingOrder={["asc", "desc", null]}
        rowClass="cursor-pointer"
        onGridReady={(e) => {
          apiRef.current = e.api;
          e.api.applyColumnState({
            state: sort ? [{ colId: sort.sort, sort: sort.order }] : [],
            defaultState: { sort: null },
          });
        }}
        onSortChanged={onSortChanged}
        onRowClicked={(e) => e.data && onOpen(e.data.case_id)}
        onCellKeyDown={onCellKeyDown}
        onRowDataUpdated={() => setRenderedKey(readyKeyRef.current)}
        onFirstDataRendered={() => setRenderedKey(readyKeyRef.current)}
        overlayNoRowsTemplate="No cases"
      />
    </div>
  );
}
