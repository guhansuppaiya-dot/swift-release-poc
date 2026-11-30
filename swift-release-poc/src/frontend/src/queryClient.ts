import { QueryClient } from "@tanstack/react-query";
import { errorStatus } from "@/lib/api";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // One retry for transient errors; never retry 4xx (401 identity, 404 case, 422).
        retry: (count, error) => {
          const status = errorStatus(error);
          return count < 1 && (status === null || status >= 500);
        },
      },
    },
  });
}
