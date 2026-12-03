import { screen, waitFor, within } from "@testing-library/react";
import { CASES } from "@/test/fixtures";
import { requests } from "@/test/handlers";
import { renderRoute } from "@/test/render";

const listCalls = () => requests.filter((r) => r.path === "/api/cases");
const lastList = () => listCalls().at(-1)!.params;
const grid = () => screen.getByTestId("worklist-rows-ready");
const dataRows = () => within(grid()).getAllByRole("row").filter((r) => r.getAttribute("data-row-index") !== null);

async function ready() {
  await waitFor(() => expect(grid()).toHaveAttribute("data-query-key", expect.stringMatching(/page/)));
}

describe("Release worklist (contracts/ui-routes.md Worklist)", () => {
  it("lets the URL drive the request params", async () => {
    renderRoute("/worklist?status=posted&page_size=25&sort=material&order=asc");
    expect(await screen.findByRole("heading", { name: "Release worklist" })).toBeInTheDocument();
    await waitFor(() =>
      expect(lastList()).toEqual({ page: "1", page_size: "25", sort: "material", order: "asc", status: "posted" }),
    );
    const n = CASES.filter((c) => c.status === "posted").length;
    expect(await screen.findByText(`${n} cases`)).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toHaveValue("posted");
  });

  it("renders rows and sets the rows-ready hook for the current query", async () => {
    renderRoute("/worklist?page_size=25");
    await ready();
    expect(grid().getAttribute("data-query-key")).toContain('"page_size",25');
    expect(dataRows()).toHaveLength(25);
    expect(screen.getByText("60 cases")).toBeInTheDocument();
  });

  it("cycles the sort from a header click and updates the URL", async () => {
    const { user, router } = renderRoute("/worklist");
    await ready();
    const header = screen.getByText("Material");
    await user.click(header);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sort: "material", order: "asc" }));
    await user.click(screen.getByText("Material"));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sort: "material", order: "desc" }));
    await user.click(screen.getByText("Material"));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it("resets the page to 1 when a filter changes", async () => {
    const { user, router } = renderRoute("/worklist?page=2&page_size=25");
    await ready();
    await user.selectOptions(screen.getByLabelText("Plant"), "PLT-02");
    await waitFor(() => expect(router.state.location.search).toEqual({ page_size: 25, plant: "PLT-02" }));
    await waitFor(() => expect(lastList()).toMatchObject({ page: "1", plant: "PLT-02" }));
  });

  it("debounces the search box by 300 ms", async () => {
    const { user, router } = renderRoute("/worklist");
    await ready();
    await user.type(screen.getByRole("searchbox", { name: "Search lot, material or PO" }), "SKU-1");
    expect(router.state.location.search).toEqual({});
    await waitFor(() => expect(router.state.location.search).toEqual({ q: "SKU-1" }), { timeout: 2000 });
    await waitFor(() => expect(lastList()).toMatchObject({ q: "SKU-1" }));
    expect(listCalls().filter((c) => c.params.q).length).toBe(1);
  });

  it("pages with the pager and disables buttons at the ends", async () => {
    const { user, router } = renderRoute("/worklist?page_size=25");
    await ready();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "First page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(router.state.location.search).toEqual({ page: 2, page_size: 25 }));
    expect(await screen.findByText("Page 2 of 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Last page" }));
    expect(await screen.findByText("Page 3 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Last page" })).toBeDisabled();
    await user.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "100");
    await waitFor(() => expect(router.state.location.search).toEqual({ page_size: 100 }));
  });

  it("shows the empty state and clears filters", async () => {
    const { user, router } = renderRoute("/worklist?q=zzzz-none");
    expect(await screen.findByText("No cases match these filters")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: "Clear filters" });
    await user.click(buttons.at(-1)!);
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(await screen.findByText("60 cases")).toBeInTheDocument();
  });

  it("opens the case on row click", async () => {
    const { user, router } = renderRoute("/worklist");
    await ready();
    const first = dataRows()[0]!;
    const lot = within(first).getAllByRole("gridcell")[0]!.textContent!;
    await user.click(within(first).getAllByRole("gridcell")[1]!);
    const c = CASES.find((x) => x.inspection_lot === lot)!;
    await waitFor(() => expect(router.state.location.pathname).toBe(`/cases/${c.case_id}`));
  });

  it("opens the case with Enter on a focused row", async () => {
    const { user, router } = renderRoute("/worklist");
    await ready();
    const cell = within(dataRows()[0]!).getAllByRole("gridcell")[0]!;
    cell.focus();
    await user.click(cell);
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/cases\//));
    router.history.back();
    await waitFor(() => expect(router.state.location.pathname).toBe("/worklist"));
    await ready();
    const again = within(dataRows()[0]!).getAllByRole("gridcell")[0]!;
    again.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/cases\//));
  });

  it("restores the worklist view on Back", async () => {
    const { user, router } = renderRoute("/worklist?status=posted&page_size=25");
    await ready();
    await user.click(within(dataRows()[0]!).getAllByRole("gridcell")[1]!);
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/cases\//));
    router.history.back();
    await waitFor(() => expect(router.state.location.search).toEqual({ status: "posted", page_size: 25 }));
    expect(await screen.findByLabelText("Status")).toHaveValue("posted");
  });

  it("rewrites an invalid URL to the defaults", async () => {
    const { router } = renderRoute("/worklist?page=abc&status=bogus");
    await waitFor(() => expect(router.state.location.searchStr).toBe(""));
    await ready();
  });

  it("follows the server when paging past the end", async () => {
    const { router } = renderRoute("/worklist?page=9&page_size=25");
    await waitFor(() => expect(router.state.location.search).toEqual({ page: 3, page_size: 25 }));
  });
});
