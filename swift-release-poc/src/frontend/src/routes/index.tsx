import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { getCaseSummaryOptions } from "@/client/@tanstack/react-query.gen";
import { StatusCards, StatusCardsSkeleton } from "@/components/home/StatusCards";
import { StatusChart } from "@/components/home/StatusChart";
import { RouteError } from "@/components/shell/RouteError";

export const Route = createFileRoute("/")({
  loader: ({ context }) => void context.queryClient.prefetchQuery(getCaseSummaryOptions()),
  component: HomePage,
});

function HomePage() {
  const summary = useQuery(getCaseSummaryOptions());
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Release overview</h1>
        <p className="text-muted-foreground text-sm">Synthetic release cases by status. Select a status to open the worklist.</p>
      </div>
      {summary.isError ? (
        <RouteError error={summary.error} reset={() => void summary.refetch()} />
      ) : summary.data ? (
        <>
          <StatusCards summary={summary.data} />
          <StatusChart data={summary.data.by_status} />
        </>
      ) : (
        <StatusCardsSkeleton />
      )}
    </section>
  );
}
