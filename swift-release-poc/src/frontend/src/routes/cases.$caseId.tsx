import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getCaseOptions } from "@/client/@tanstack/react-query.gen";
import type { CaseDetail } from "@/client/types.gen";
import { CaseHeader } from "@/components/case/CaseHeader";
import { DecisionForm } from "@/components/case/DecisionForm";
import { ResultsTable } from "@/components/case/ResultsTable";
import { Button } from "@/components/ui/button";
import { errorStatus } from "@/lib/api";

export const Route = createFileRoute("/cases/$caseId")({
  loader: async ({ context, params }) => {
    try {
      return await context.queryClient.ensureQueryData(getCaseOptions({ path: { case_id: params.caseId } }));
    } catch (error) {
      const status = errorStatus(error);
      if (status === 404 || status === 422) throw notFound();
      throw error;
    }
  },
  staticData: {
    crumbs: (data) => [
      { label: "Release worklist", to: "/worklist" },
      { label: (data as CaseDetail | undefined)?.inspection_lot ?? "Case" },
    ],
  },
  notFoundComponent: CaseNotFound,
  component: CasePage,
});

function CaseNotFound() {
  return (
    <section className="mx-auto max-w-lg py-16 text-center">
      <h1 className="text-2xl font-semibold">Case not found</h1>
      <p className="text-muted-foreground mt-2">No release case exists at this address.</p>
      <Button asChild className="mt-6">
        <Link to="/worklist">Back to worklist</Link>
      </Button>
    </section>
  );
}

function CasePage() {
  const { caseId } = Route.useParams();
  const loaded = Route.useLoaderData();
  const { data } = useQuery(getCaseOptions({ path: { case_id: caseId } }));
  const c = data ?? loaded;
  if (!c) return null;
  return (
    <div className="space-y-6">
      <CaseHeader c={c} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ResultsTable results={c.results} />
        <DecisionForm key={`${c.case_id}-${c.version}`} c={c} />
      </div>
    </div>
  );
}
