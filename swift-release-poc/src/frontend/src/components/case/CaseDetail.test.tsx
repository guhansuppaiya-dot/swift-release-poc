import { screen, waitFor, within } from "@testing-library/react";
import { delay, HttpResponse, http } from "@/test/mockHttp";
import { FIRST } from "@/test/fixtures";
import { requests } from "@/test/handlers";
import { renderRoute } from "@/test/render";
import { server } from "@/test/server";

const path = `/cases/${FIRST.case_id}`;
const posts = () => requests.filter((r) => r.method === "POST");

async function open() {
  const r = renderRoute(path);
  await screen.findByRole("heading", { name: `Inspection lot ${FIRST.inspection_lot}` });
  return r;
}

describe("Case detail (contracts/ui-routes.md Case detail)", () => {
  it("shows the header fields, local time with zone, and version", async () => {
    await open();
    const dl = screen.getByText("Material").closest("dl")!;
    expect(within(dl).getByText(FIRST.material)).toBeInTheDocument();
    expect(within(dl).getByText(FIRST.vendor)).toBeInTheDocument();
    expect(within(dl).getByText(FIRST.plant)).toBeInTheDocument();
    expect(within(dl).getByText(String(FIRST.version))).toBeInTheDocument();
    expect(within(dl).getByText(/\d{2} \w{3} \d{4} \d{2}:\d{2} \S+/)).toBeInTheDocument();
    expect(screen.getByText("Awaiting decision")).toBeInTheDocument();
    const crumbs = screen.getByRole("navigation", { name: /breadcrumb/i });
    await waitFor(() => expect(within(crumbs).getByText(FIRST.inspection_lot)).toHaveAttribute("aria-current", "page"));
  });

  it("shows the results table with Pass/Fail text and dashes for open limits", async () => {
    await open();
    const table = screen.getByRole("table");
    expect(within(table).getAllByText("Pass")).toHaveLength(2);
    expect(within(table).getByText("Fail")).toBeInTheDocument();
    expect(within(table).getByText("—")).toBeInTheDocument();
  });

  it("shows an error next to Decision on empty submit and sends nothing", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByText("Choose a decision.")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("requires a reason for Reject and counts characters", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: "Reject" }));
    await user.type(screen.getByRole("textbox", { name: "Reason" }), "short");
    expect(screen.getByText("5/1000")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByText(/at least 10 characters/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveAttribute("aria-invalid", "true");
    expect(posts()).toHaveLength(0);
  });

  it("confirms a valid Approve as a preview", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: "Approve" }));
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      `Decision Approve received for lot ${FIRST.inspection_lot} (preview, not recorded)`,
    );
    expect(posts()[0]!.body).toEqual({ decision: "approve", reason: null, version: FIRST.version });
  });

  it("disables the button while the request is pending", async () => {
    server.use(
      http.post("/api/cases/:id/decision", async () => {
        await delay(300);
        return HttpResponse.json({}, { status: 500 });
      }),
    );
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: "Approve" }));
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByRole("button", { name: "Submitting…" })).toBeDisabled();
    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500).");
  });

  it("shows the conflict alert on 409 and refetches with Refresh case", async () => {
    server.use(
      http.post("/api/cases/:id/decision", () =>
        HttpResponse.json({ detail: "Case has changed; refresh to continue", current_version: 9 }, { status: 409 }),
      ),
    );
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: "Approve" }));
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This case has changed. Refresh to continue.");
    const before = requests.filter((r) => r.path === `/api/cases/${FIRST.case_id}`).length;
    await user.click(within(alert).getByRole("button", { name: "Refresh case" }));
    await waitFor(() =>
      expect(requests.filter((r) => r.path === `/api/cases/${FIRST.case_id}`).length).toBeGreaterThan(before),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the server message on 422", async () => {
    server.use(
      http.post("/api/cases/:id/decision", () =>
        HttpResponse.json({ detail: [{ msg: "Value error, reason must be 10-1000 characters" }] }, { status: 422 }),
      ),
    );
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: "Approve" }));
    await user.click(screen.getByRole("button", { name: "Submit decision" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("reason must be 10-1000 characters");
  });

  it("shows Case not found for an unknown id", async () => {
    const { user, router } = renderRoute("/cases/00000000-0000-0000-0000-000000000000");
    expect(await screen.findByRole("heading", { name: "Case not found" })).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Back to worklist" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/worklist"));
  });
});
