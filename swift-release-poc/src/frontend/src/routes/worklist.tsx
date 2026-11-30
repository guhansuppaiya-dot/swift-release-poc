import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { getCaseFacetsOptions, listCasesOptions } from "@/client/@tanstack/react-query.gen";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CasesGrid, type SortState } from "@/components/worklist/CasesGrid";
import { type FilterChange, FilterBar } from "@/components/worklist/FilterBar";
import { Pager } from "@/components/worklist/Pager";
import {
  hasFilters,
  parseWorklistSearch,
  queryKeyString,
  toApiQuery,
  type WorklistSearch,
} from "@/lib/worklistSearch";

export const Route = createFileRoute("/worklist")({
  validateSearch: (raw: Record<string, unknown>): WorklistSearch => parseWorklistSearch(raw),
  loaderDeps: ({ search }) => search,
  // Prefetch without blocking: the page keeps the previous rows while the next ones load.
  loader: ({ context, deps }) => {
    void context.queryClient.prefetchQuery(listCasesOptions({ query: toApiQuery(deps) }));
    void context.queryClient.prefetchQuery(getCaseFacetsOptions());
  },
  staticData: { crumbs: [{ label: "Release worklist" }] },
  component: WorklistPage,
});

function sameSearch(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const norm = (o: Record<string, unknown>) =>
    JSON.stringify(Object.entries(o).sort(([x], [y]) => x.localeCompare(y)));
  return norm(a) === norm(b);
}

function WorklistPage() {
  const search = Route.useSearch();
  const rawSearch = useLocation({ select: (l) => l.search }) as Record<string, unknown>;
  const navigate = useNavigate({ from: "/worklist" });
  const apiQuery = toApiQuery(search);
  const key = queryKeyString(apiQuery);
  const cases = useQuery({ ...listCasesOptions({ query: apiQuery }), placeholderData: keepPreviousData });

  const go = (next: WorklistSearch, replace = false) =>
    navigate({ search: parseWorklistSearch(next), replace });

  // Invalid or non-canonical URL values are dropped by the schema: rewrite the address.
  // Derived from the location alone so a render between two router updates cannot revert it.
  useEffect(() => {
    const canonical = parseWorklistSearch(rawSearch);
    if (!sameSearch(rawSearch, canonical)) void navigate({ search: canonical, replace: true });
  }, [rawSearch, navigate]);

  // Paging past the end: the server clamps the page, the URL follows.
  const servedPage = cases.isPlaceholderData ? undefined : cases.data?.page;
  useEffect(() => {
    if (servedPage !== undefined && servedPage !== apiQuery.page) {
      void navigate({ search: (s) => parseWorklistSearch({ ...s, page: servedPage }), replace: true });
    }
  }, [servedPage, apiQuery.page, navigate]);

  const onFilter = (change: FilterChange) => go({ ...search, ...change, page: undefined });
  const onClear = () =>
    go({ page_size: search.page_size, sort: search.sort, order: search.order });
  const onSort = (s: SortState) =>
    go({ ...search, sort: (s?.sort as WorklistSearch["sort"]) ?? undefined, order: s?.order, page: undefined });

  const data = cases.data;
  const sort: SortState = search.sort ? { sort: search.sort, order: search.order ?? "desc" } : null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">Release worklist</h1>
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {data ? `${data.total} cases` : "Loading cases…"}
        </p>
      </div>
      <FilterBar search={search} onChange={onFilter} onClear={onClear} />
      {cases.isError && !data ? (
        <div role="alert" className="border-destructive/40 rounded-md border p-4 text-sm">
          Could not load cases.{" "}
          <Button variant="link" className="h-auto p-0" onClick={() => void cases.refetch()}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div role="status" aria-label="Loading…" className="space-y-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : data.total === 0 ? (
        <div className="rounded-md border border-dashed p-10 text-center">
          <p className="font-medium">No cases match these filters</p>
          <Button variant="outline" className="mt-4" onClick={onClear} disabled={!hasFilters(search)}>
            Clear filters
          </Button>
        </div>
      ) : (
        <>
          <CasesGrid
            rows={data.items}
            sort={sort}
            readyKey={cases.isPlaceholderData ? "" : key}
            onSortChange={onSort}
            onOpen={(caseId) => void navigate({ to: "/cases/$caseId", params: { caseId } })}
          />
          <Pager
            page={data.page}
            pageSize={data.page_size}
            total={data.total}
            onPage={(page) => go({ ...search, page })}
            onPageSize={(size) =>
              go({ ...search, page_size: size as WorklistSearch["page_size"], page: undefined })
            }
          />
        </>
      )}
    </section>
  );
}
