import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toApiError } from "@/lib/api";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const queryReset = useQueryErrorResetBoundary();
  const { detail } = toApiError(error);
  return (
    <div role="alert" className="border-destructive/40 bg-destructive/5 mx-auto max-w-xl rounded-lg border p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle aria-hidden className="text-destructive mt-0.5 size-5 shrink-0" />
        <div>
          <h2 className="font-semibold">Something went wrong</h2>
          <p className="text-muted-foreground mt-1 text-sm">{detail}</p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => {
              queryReset.reset();
              reset();
              void router.invalidate();
            }}
          >
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
