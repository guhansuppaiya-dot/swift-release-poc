import { useQuery } from "@tanstack/react-query";
import { getMeOptions, getSecretStatusOptions } from "@/client/@tanstack/react-query.gen";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { errorStatus } from "@/lib/api";

function initials(name: string): string {
  return name
    .split(/[\s._@-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** Signed-in user from the forwarded identity (POC 1), with identity states (ui-routes.md). */
export function UserMenu() {
  const me = useQuery({ ...getMeOptions(), retry: false });
  const secret = useQuery(getSecretStatusOptions());

  if (me.isPending) return <span className="text-muted-foreground text-sm">Loading user…</span>;
  if (me.isError) {
    const text =
      errorStatus(me.error) === 401 ? "Not signed in through the workspace" : "Unknown user";
    return <span className="text-muted-foreground text-sm">{text}</span>;
  }
  const user = me.data;
  const secretText =
    secret.data === undefined ? "Secret available: unknown" : `Secret available: ${secret.data.available ? "yes" : "no"}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="gap-2 px-2" data-testid="user-menu">
          <Avatar className="size-7" aria-hidden>
            <AvatarFallback className="text-xs">{initials(user.display_name)}</AvatarFallback>
          </Avatar>
          <span className="max-w-48 truncate">{user.display_name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="font-normal">
          <div className="font-medium">{user.display_name}</div>
          <div className="text-muted-foreground text-xs break-all">{user.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5 text-sm">
          <div className="text-muted-foreground text-xs">Groups</div>
          {user.groups_status === "unavailable" ? (
            <div>Groups unavailable</div>
          ) : user.groups.length ? (
            <ul className="list-inside list-disc">
              {user.groups.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          ) : (
            <div>No groups</div>
          )}
        </div>
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5 text-sm">{secretText}</div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
