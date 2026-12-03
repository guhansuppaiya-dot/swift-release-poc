import { screen, waitFor, within } from "@testing-library/react";
import { delay, HttpResponse, http } from "@/test/mockHttp";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/labels";
import { CASES, summary } from "@/test/fixtures";
import { renderRoute } from "@/test/render";
import { server } from "@/test/server";

describe("Home (spec US4)", () => {
  it("shows 7 status cards in state-machine order plus Total", async () => {
    renderRoute("/");
    expect(await screen.findByRole("heading", { name: "Release overview" })).toBeInTheDocument();
    const s = summary();
    const links = await screen.findAllByRole("link", { name: /: \d+ cases$/ });
    expect(links.map((l) => l.getAttribute("aria-label"))).toEqual(
      STATUS_ORDER.map((st) => `${STATUS_LABELS[st]}: ${s.by_status.find((b) => b.status === st)!.count} cases`),
    );
    const total = screen.getByText("Total").closest("[data-slot=card]")!;
    expect(within(total as HTMLElement).getByText(String(CASES.length))).toBeInTheDocument();
    expect(links[4]).toHaveAttribute("href", "/worklist?status=posted");
  });

  it("opens the filtered worklist with the same count", async () => {
    const { user, router } = renderRoute("/");
    const posted = summary().by_status.find((b) => b.status === "posted")!.count;
    await user.click(await screen.findByRole("link", { name: `Posted: ${posted} cases` }));
    await waitFor(() => expect(router.state.location.search).toEqual({ status: "posted" }));
    expect(await screen.findByText(`${posted} cases`)).toBeInTheDocument();
  });

  it("shows 7 skeleton cards while loading", async () => {
    server.use(
      http.get("/api/cases/summary", async () => {
        await delay(400);
        return HttpResponse.json(summary());
      }),
    );
    renderRoute("/");
    expect(await screen.findAllByTestId("status-card-skeleton")).toHaveLength(7);
  });

  it("shows the error alert when the summary fails", async () => {
    server.use(http.get("/api/cases/summary", () => HttpResponse.json({ detail: "down" }, { status: 503 })));
    renderRoute("/");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("down");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("renders the status chart with an accessible summary", async () => {
    renderRoute("/");
    expect(await screen.findByText("Cases by status")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Posted: \d+/ })).toBeInTheDocument();
  });
});
