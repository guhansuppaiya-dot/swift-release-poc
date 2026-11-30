import type { QueryClient } from "@tanstack/react-query";
import { createRouter, type RouterHistory } from "@tanstack/react-router";
import { NotFound } from "@/components/shell/NotFound";
import { PendingFallback } from "@/components/shell/PendingFallback";
import { RouteError } from "@/components/shell/RouteError";
import { routeTree } from "@/routeTree.gen";

export type RouterContext = { queryClient: QueryClient };

export type Crumb = { label: string; to?: "/" | "/worklist" };

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** Breadcrumb items this route adds after "Home" (contracts/ui-routes.md). */
    crumbs?: Crumb[] | ((loaderData: unknown) => Crumb[]);
  }
}

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    history,
    context: { queryClient },
    defaultPreload: "intent",
    // TanStack Query owns caching; the router always asks it (research R2).
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 300,
    defaultPendingComponent: PendingFallback,
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFound,
    scrollRestoration: true,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
