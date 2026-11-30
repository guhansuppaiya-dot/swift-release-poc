import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { getCaseFacetsOptions } from "@/client/@tanstack/react-query.gen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { BUCKET_LABELS, BUCKET_ORDER, STATUS_LABELS, STATUS_ORDER } from "@/lib/labels";
import type { WorklistSearch } from "@/lib/worklistSearch";

type FilterKey = "status" | "bucket" | "plant" | "vendor" | "q";
export type FilterChange = Partial<Pick<WorklistSearch, FilterKey>>;

export const SEARCH_DEBOUNCE_MS = 300;

export function FilterBar({
  search,
  onChange,
  onClear,
}: {
  search: WorklistSearch;
  onChange: (change: FilterChange) => void;
  onClear: () => void;
}) {
  const facets = useQuery(getCaseFacetsOptions());
  const [q, setQ] = useState(search.q ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Keep the box in step with the URL (Back button, Clear filters).
  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onSearch = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => onChange({ q: value.trim() ? value.trim() : undefined }),
      SEARCH_DEBOUNCE_MS,
    );
  };

  const select = (key: Exclude<FilterKey, "q">, label: string, options: { value: string; label: string }[]) => (
    <div className="grid gap-1">
      <Label htmlFor={`filter-${key}`}>{label}</Label>
      <NativeSelect
        id={`filter-${key}`}
        value={search[key] ?? ""}
        onChange={(e) => onChange({ [key]: e.target.value || undefined })}
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );

  const toOptions = (values: string[] | undefined) => (values ?? []).map((v) => ({ value: v, label: v }));

  return (
    <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-3 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.5fr)_auto]">
      {select("status", "Status", STATUS_ORDER.map((s) => ({ value: s, label: STATUS_LABELS[s] })))}
      {select("bucket", "Bucket", BUCKET_ORDER.map((b) => ({ value: b, label: BUCKET_LABELS[b] })))}
      {select("plant", "Plant", toOptions(facets.data?.plants))}
      {select("vendor", "Vendor", toOptions(facets.data?.vendors))}
      <div className="grid gap-1">
        <Label htmlFor="filter-q">Search</Label>
        <Input
          id="filter-q"
          type="search"
          aria-label="Search lot, material or PO"
          placeholder="Lot, material or PO"
          maxLength={50}
          value={q}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>
      <Button variant="outline" onClick={onClear}>
        Clear filters
      </Button>
    </div>
  );
}
