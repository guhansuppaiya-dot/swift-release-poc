import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const ME = {
  display_name: "Guhan S",
  email: "guhan@example.com",
  user_id: "1",
  groups: ["elc-group", "users"],
  groups_status: "ok",
  identity_source: "forwarded-user",
};

function mockFetch(routes: Record<string, { status: number; body: unknown }>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const r = routes[url] ?? { status: 404, body: { detail: "Not Found" } };
      return Promise.resolve(
        new Response(JSON.stringify(r.body), {
          status: r.status,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }),
  );
}

function renderApp() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <App />
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("identity card", () => {
  it("shows loading first", () => {
    mockFetch({ "/api/me": { status: 200, body: ME } });
    renderApp();
    expect(screen.getByText(/loading your identity/i)).toBeInTheDocument();
  });

  it("shows name, email and groups", async () => {
    mockFetch({ "/api/me": { status: 200, body: ME } });
    renderApp();
    expect(await screen.findByText("Guhan S")).toBeInTheDocument();
    expect(screen.getByText("guhan@example.com")).toBeInTheDocument();
    expect(screen.getByText("elc-group")).toBeInTheDocument();
    expect(screen.getByText("users")).toBeInTheDocument();
  });

  it("says no additional groups when only defaults", async () => {
    mockFetch({ "/api/me": { status: 200, body: { ...ME, groups: ["users"] } } });
    renderApp();
    expect(await screen.findByText(/no additional groups/i)).toBeInTheDocument();
  });

  it("explains when groups could not be loaded", async () => {
    mockFetch({
      "/api/me": { status: 200, body: { ...ME, groups: [], groups_status: "unavailable" } },
    });
    renderApp();
    expect(await screen.findByText(/groups could not be loaded/i)).toBeInTheDocument();
    expect(screen.getByText("Guhan S")).toBeInTheDocument();
  });

  it("shows an error for 401", async () => {
    mockFetch({ "/api/me": { status: 401, body: { detail: "No forwarded user identity" } } });
    renderApp();
    expect(await screen.findByRole("alert")).toHaveTextContent(/not signed in/i);
  });
});

describe("secret indicator", () => {
  const SECRET = { available: true, scope: "swift-poc", key: "demo-key" };

  it("shows yes when the secret is available", async () => {
    mockFetch({
      "/api/me": { status: 200, body: ME },
      "/api/secret-status": { status: 200, body: SECRET },
    });
    renderApp();
    const el = await screen.findByTestId("secret-status");
    expect(el).toHaveTextContent("Secret available: yes");
    expect(el).toHaveTextContent("swift-poc/demo-key");
  });

  it("shows no when the secret is not available", async () => {
    mockFetch({
      "/api/me": { status: 200, body: ME },
      "/api/secret-status": { status: 200, body: { ...SECRET, available: false } },
    });
    renderApp();
    expect(await screen.findByTestId("secret-status")).toHaveTextContent("Secret available: no");
  });

  it("shows no when the status call fails", async () => {
    mockFetch({ "/api/me": { status: 200, body: ME } });
    renderApp();
    expect(await screen.findByTestId("secret-status")).toHaveTextContent("Secret available: no");
  });
});
