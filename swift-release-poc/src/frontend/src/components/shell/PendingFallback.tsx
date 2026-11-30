import { Skeleton } from "@/components/ui/skeleton";

export function PendingFallback() {
  return (
    <div role="status" aria-label="Loading…" className="space-y-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
