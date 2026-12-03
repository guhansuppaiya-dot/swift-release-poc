import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "@/test/mockHttp";
import { meServerError, meUnauthorized } from "@/test/handlers";
import { renderRoute } from "@/test/render";
import { server } from "@/test/server";
import { UI_STORAGE_KEY } from "@/store/ui";

const mainNav = () => screen.getByRole("navigation", { name: "Main" });
const findMainNav = () => screen.findByRole("navigation", { name: "Main" });
const crumbs = () => screen.getByRole("navigation", { name: /breadcrumb/i });

describe("App shell (contracts/ui-routes.md)", () => {
  it("shows the main nav with the active link marked", async () => {
    renderRoute("/worklist");
    const nav = await findMainNav();
    const worklist = await within(nav).findByRole("link", { name: "Release worklist" });
    await waitFor(() => expect(worklist).toHaveAttribute("aria-current", "page"));
    expect(within(nav).getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });

  it("builds breadcrumbs per route", async () => {
    const { user } = renderRoute("/");
    await waitFor(() => expect(within(crumbs()).getByText("Home")).toHaveAttribute("aria-current", "page"));
    await user.click(within(mainNav()).getByRole("link", { name: "Release worklist" }));
    await waitFor(() =>
      expect(within(crumbs()).getByText("Release worklist")).toHaveAttribute("aria-current", "page"),
    );
    expect(within(crumbs()).getByRole("link", { name: "Home" })).toBeInTheDocument();
  });

  it("collapses the nav and persists the choice", async () => {
    const { user } = renderRoute("/");
    await user.click(await screen.findByRole("button", { name: "Collapse navigation" }));
    expect(screen.getByRole("button", { name: "Expand navigation" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(UI_STORAGE_KEY)!).state.sidebarCollapsed).toBe(true);
  });

  it("switches theme from the Theme menu and toggles html.dark", async () => {
    const { user } = renderRoute("/");
    await user.click(await screen.findByRole("button", { name: "Theme" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Dark" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(JSON.parse(localStorage.getItem(UI_STORAGE_KEY)!).state.theme).toBe("dark");
    await user.click(screen.getByRole("button", { name: "Theme" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Light" }));
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("shows the user menu with name, email, groups and secret status", async () => {
    const { user } = renderRoute("/");
    await user.click(await screen.findByRole("button", { name: /QC Analyst/ }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("qc.analyst@example.com")).toBeInTheDocument();
    expect(within(menu).getByText("qc-analysts")).toBeInTheDocument();
    expect(within(menu).getByText("Secret available: yes")).toBeInTheDocument();
  });

  it("shows 'Groups unavailable' and 'Secret available: no'", async () => {
    server.use(
      http.get("/api/me", () =>
        HttpResponse.json({
          display_name: "QC Analyst",
          email: "qc.analyst@example.com",
          groups: [],
          groups_status: "unavailable",
          identity_source: "forwarded-user",
        }),
      ),
      http.get("/api/secret-status", () =>
        HttpResponse.json({ available: false, scope: "s", key: "k" }),
      ),
    );
    const { user } = renderRoute("/");
    await user.click(await screen.findByRole("button", { name: /QC Analyst/ }));
    expect(await screen.findByText("Groups unavailable")).toBeInTheDocument();
    expect(await screen.findByText("Secret available: no")).toBeInTheDocument();
  });

  it("shows the 401 identity state", async () => {
    server.use(meUnauthorized);
    renderRoute("/");
    expect(await screen.findByText("Not signed in through the workspace")).toBeInTheDocument();
  });

  it("shows 'Unknown user' when identity fails", async () => {
    server.use(meServerError);
    renderRoute("/");
    expect(await screen.findByText("Unknown user")).toBeInTheDocument();
  });

  it("renders Page not found inside the shell for unknown paths", async () => {
    const { user, router } = renderRoute("/nope");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(mainNav()).toBeInTheDocument();
    await waitFor(() => expect(within(crumbs()).getByText("Not found")).toBeInTheDocument());
    await user.click(screen.getByRole("link", { name: "Go to Home" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("shows an alert with Try again when a route fails", async () => {
    server.use(http.get("/api/cases/:id", () => HttpResponse.json({ detail: "boom" }, { status: 500 })));
    const { user } = renderRoute("/cases/00000000-0000-4000-8000-000000000001");
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("boom")).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: /Inspection lot/ })).toBeInTheDocument();
  });

  it("has a skip link and moves focus to main after navigation", async () => {
    const { user } = renderRoute("/");
    const skip = await screen.findByRole("link", { name: "Skip to content" });
    await user.click(skip);
    expect(screen.getByRole("main")).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await user.click(within(mainNav()).getByRole("link", { name: "Release worklist" }));
    await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
  });
});
