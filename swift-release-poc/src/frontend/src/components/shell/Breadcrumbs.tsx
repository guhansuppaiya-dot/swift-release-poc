import { Link, useMatches } from "@tanstack/react-router";
import { Fragment } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { Crumb } from "@/router";

export function Breadcrumbs() {
  const matches = useMatches();
  const crumbs: Crumb[] = [{ label: "Home", to: "/" }];
  for (const m of matches) {
    const c = m.staticData?.crumbs;
    if (c) crumbs.push(...(typeof c === "function" ? c(m.loaderData) : c));
  }
  if (matches.some((m) => m.status === "notFound" || (m as { _notFound?: boolean })._notFound)) {
    crumbs.push({ label: "Not found" });
  }
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <Fragment key={`${crumb.label}-${i}`}>
              <BreadcrumbItem>
                {last || !crumb.to ? (
                  <BreadcrumbPage aria-current={last ? "page" : undefined}>{crumb.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link to={crumb.to}>{crumb.label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {!last && <BreadcrumbSeparator />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
