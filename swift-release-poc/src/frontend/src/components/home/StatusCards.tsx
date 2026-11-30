import { Link } from "@tanstack/react-router";
import type { CaseSummary } from "@/client/types.gen";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/labels";

/** One linked card per status, in state-machine order, plus a Total card (SC-010). */
export function StatusCards({ summary }: { summary: CaseSummary }) {
  const counts = new Map(summary.by_status.map((s) => [s.status, s.count]));
  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {STATUS_ORDER.map((status) => {
        const count = counts.get(status) ?? 0;
        const label = STATUS_LABELS[status];
        return (
          <li key={status}>
            <Link
              to="/worklist"
              search={{ status }}
              aria-label={`${label}: ${count} cases`}
              className="focus-visible:ring-ring/50 block rounded-xl focus-visible:ring-[3px] focus-visible:outline-none"
            >
              <Card className="hover:bg-accent/50 h-full transition-colors">
                <CardHeader>
                  <CardTitle className="text-muted-foreground text-sm font-medium">{label}</CardTitle>
                </CardHeader>
                <CardContent className="text-3xl font-semibold tabular-nums">{count}</CardContent>
              </Card>
            </Link>
          </li>
        );
      })}
      <li>
        <Card className="bg-muted/50 h-full">
          <CardHeader>
            <CardTitle className="text-muted-foreground text-sm font-medium">Total</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-semibold tabular-nums">{summary.total}</CardContent>
        </Card>
      </li>
    </ul>
  );
}

export function StatusCardsSkeleton() {
  return (
    <div role="status" aria-label="Loading…" className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {STATUS_ORDER.map((s) => (
        <Skeleton key={s} data-testid="status-card-skeleton" className="h-28 rounded-xl" />
      ))}
    </div>
  );
}
