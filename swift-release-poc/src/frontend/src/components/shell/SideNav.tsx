import { Link } from "@tanstack/react-router";
import { ClipboardList, Home, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/store/ui";

const LINKS = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/worklist", label: "Release worklist", icon: ClipboardList, exact: false },
] as const;

export function NavLinks({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {LINKS.map(({ to, label, icon: Icon, exact }) => (
        <li key={to}>
          <Link
            to={to}
            activeOptions={{ exact, includeSearch: false }}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            className={cn(
              "text-sidebar-foreground/80 hover:bg-accent hover:text-accent-foreground flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium",
              "data-[status=active]:bg-accent data-[status=active]:text-accent-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            <span className={cn(collapsed && "sr-only")}>{label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Desktop side navigation (240 px, collapses to a 64 px icon rail; research R9). */
export function SideNav() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggle = useUiStore((s) => s.toggleSidebar);
  return (
    <aside
      className={cn(
        "bg-sidebar sticky top-0 hidden h-screen shrink-0 flex-col border-r md:flex",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <div className={cn("flex h-14 items-center border-b px-4 font-semibold", collapsed && "justify-center px-0")}>
        <span aria-hidden className="bg-primary text-primary-foreground grid size-7 place-items-center rounded text-xs">
          SR
        </span>
        <span className={cn("ml-2", collapsed && "sr-only")}>Swift Release</span>
      </div>
      <nav aria-label="Main" className="flex-1 p-2">
        <NavLinks collapsed={collapsed} />
      </nav>
      <div className="border-t p-2">
        <Button
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
        >
          {collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
          <span className={cn(collapsed && "sr-only")} aria-hidden>
            Collapse
          </span>
        </Button>
      </div>
    </aside>
  );
}
