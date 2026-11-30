import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PAGE_SIZES } from "@/lib/worklistSearch";

export function Pager({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  const atStart = page <= 1;
  const atEnd = page >= last;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Label htmlFor="page-size" className="text-sm whitespace-nowrap">
          Rows per page
        </Label>
        <NativeSelect
          id="page-size"
          className="w-20"
          value={pageSize}
          onChange={(e) => onPageSize(Number(e.target.value))}
        >
          {PAGE_SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" aria-label="First page" disabled={atStart} onClick={() => onPage(1)}>
          <ChevronFirst aria-hidden />
        </Button>
        <Button variant="outline" size="icon" aria-label="Previous page" disabled={atStart} onClick={() => onPage(page - 1)}>
          <ChevronLeft aria-hidden />
        </Button>
        <span className="px-3 text-sm tabular-nums" aria-live="polite">
          Page {page} of {last}
        </span>
        <Button variant="outline" size="icon" aria-label="Next page" disabled={atEnd} onClick={() => onPage(page + 1)}>
          <ChevronRight aria-hidden />
        </Button>
        <Button variant="outline" size="icon" aria-label="Last page" disabled={atEnd} onClick={() => onPage(last)}>
          <ChevronLast aria-hidden />
        </Button>
      </div>
    </div>
  );
}
