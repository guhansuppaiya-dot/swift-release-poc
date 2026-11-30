import { createRootRouteWithContext } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { NotFound } from "@/components/shell/NotFound";
import type { RouterContext } from "@/router";

export const Route = createRootRouteWithContext<RouterContext>()({
  component: AppShell,
  notFoundComponent: NotFound,
});
