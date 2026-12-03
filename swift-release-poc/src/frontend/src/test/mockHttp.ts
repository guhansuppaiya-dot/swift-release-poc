/**
 * Tiny in-house fake back end for unit tests (replaces MSW).
 *
 * Installs an axios adapter on the generated API client, so no real network is used.
 * The API mirrors the small part of MSW the tests used: `http.get/post`, `HttpResponse.json`,
 * `delay`, and a `server` with `use` / `resetHandlers` / `listen` / `close`.
 */
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { client } from "@/client/client.gen";

type Resolver = (info: { request: Request; params: Record<string, string> }) => Response | Promise<Response>;
export type Handler = { method: string; path: string; resolver: Resolver };

const handler = (method: string) => (path: string, resolver: Resolver): Handler => ({ method, path, resolver });
export const http = { get: handler("GET"), post: handler("POST") };

export const HttpResponse = {
  json: (body: unknown, init?: ResponseInit) =>
    new Response(JSON.stringify(body), {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers as Record<string, string>) },
    }),
};

export const delay = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

/** Simulated network latency for every request. */
const LATENCY_MS = 10;

/** Match `/api/cases/:caseId` style patterns; returns the path params or null. */
function match(pattern: string, pathname: string): Record<string, string> | null {
  const a = pattern.split("/");
  const b = pathname.split("/");
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.startsWith(":")) params[a[i]!.slice(1)] = decodeURIComponent(b[i]!);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export function setupServer(...initial: Handler[]) {
  let overrides: Handler[] = [];
  let previous: AxiosAdapter | undefined;
  let onUnhandled: "error" | "bypass" = "error";

  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    await delay(LATENCY_MS); // behave like a network round trip, not a synchronous reply
    const url = new URL(client.instance.getUri(config), "http://localhost");
    const method = (config.method ?? "get").toUpperCase();
    const found = [...overrides, ...initial]
      .map((h) => ({ h, params: h.method === method ? match(h.path, url.pathname) : null }))
      .find((x) => x.params);
    if (!found) {
      const msg = `[mockHttp] unhandled request: ${method} ${url.pathname}${url.search}`;
      if (onUnhandled === "error") console.error(msg);
      throw new AxiosError(msg, "ERR_NETWORK", config);
    }
    const request = new Request(url, {
      method,
      body: method === "GET" ? undefined : (config.data as BodyInit | undefined),
      headers: { "content-type": "application/json" },
    });
    const res = await found.h.resolver({ request, params: found.params! });
    const response: AxiosResponse = {
      data: await res.text(), // axios' transformResponse parses JSON
      status: res.status,
      statusText: res.statusText,
      headers: Object.fromEntries(res.headers),
      config,
      request: {},
    };
    const ok = config.validateStatus ? config.validateStatus(res.status) : res.status < 300;
    if (ok) return response;
    throw new AxiosError(
      `Request failed with status code ${res.status}`,
      res.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      response.request,
      response,
    );
  };

  return {
    listen(opts?: { onUnhandledRequest?: "error" | "bypass" }) {
      onUnhandled = opts?.onUnhandledRequest ?? "error";
      previous = client.instance.defaults.adapter as AxiosAdapter | undefined;
      client.instance.defaults.adapter = adapter;
    },
    use(...hs: Handler[]) {
      overrides = [...hs, ...overrides];
    },
    resetHandlers() {
      overrides = [];
    },
    close() {
      client.instance.defaults.adapter = previous;
    },
  };
}
