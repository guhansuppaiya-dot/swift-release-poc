import { isAxiosError } from "axios";
import { client } from "@/client/client.gen";

/** Configure the generated axios client: same origin, 10 s timeout (POC 12 research R5). */
export function configureApi(): void {
  client.setConfig({ baseURL: "", timeout: 10_000 });
}

export type ApiError = { status: number | null; detail: string };

type ValidationItem = { msg?: string; loc?: unknown[] };

/** Normalise any thrown error to `{status, detail}` for display. */
export function toApiError(error: unknown): ApiError {
  if (isAxiosError(error)) {
    const status = error.response?.status ?? null;
    const detail: unknown = error.response?.data?.detail;
    if (typeof detail === "string") return { status, detail };
    if (Array.isArray(detail)) {
      const msgs = (detail as ValidationItem[])
        .map((d) => d.msg?.replace(/^Value error, /, ""))
        .filter(Boolean);
      if (msgs.length) return { status, detail: msgs.join("; ") };
    }
    if (status === null) {
      return { status, detail: "Could not reach the server. Check your connection and try again." };
    }
    return { status, detail: `Request failed (${status}).` };
  }
  return { status: null, detail: error instanceof Error ? error.message : "Unexpected error." };
}

export function errorStatus(error: unknown): number | null {
  return isAxiosError(error) ? (error.response?.status ?? null) : null;
}
