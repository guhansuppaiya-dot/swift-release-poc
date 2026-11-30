import { DEFAULTS, parseWorklistSearch, queryKeyString, toApiQuery } from "@/lib/worklistSearch";

describe("worklist search schema (data-model.md CaseQuery)", () => {
  it("defaults to an empty search and the default API query", () => {
    expect(parseWorklistSearch({})).toEqual({});
    expect(toApiQuery({})).toEqual({ page: 1, page_size: 50, sort: "created_at", order: "desc" });
  });

  it("keeps valid values", () => {
    const s = parseWorklistSearch({
      page: 3, page_size: 100, sort: "material", order: "asc", status: "posted",
      bucket: "exception", plant: "PLT-02", vendor: "Northwind Botanicals", q: "SKU-1",
    });
    expect(s).toEqual({
      page: 3, page_size: 100, sort: "material", order: "asc", status: "posted",
      bucket: "exception", plant: "PLT-02", vendor: "Northwind Botanicals", q: "SKU-1",
    });
  });

  it.each([
    ["page", "abc"], ["page", 0], ["page", -2], ["page", 1.5],
    ["page_size", 10], ["page_size", "x"],
    ["sort", "secret"], ["order", "up"],
    ["status", "bogus"], ["bucket", "bogus"],
    ["plant", "P".repeat(21)], ["vendor", "V".repeat(81)], ["q", "x".repeat(51)], ["q", "  "],
  ])("drops an invalid %s=%s", (key, value) => {
    expect(parseWorklistSearch({ [key]: value })).toEqual({});
  });

  it("handles ?page=abc&status=bogus by falling back to defaults", () => {
    const s = parseWorklistSearch({ page: "abc", status: "bogus", plant: "PLT-01" });
    expect(s).toEqual({ plant: "PLT-01" });
  });

  it("omits page 1, page size 50 and the default sort from the URL", () => {
    expect(parseWorklistSearch({ page: 1, page_size: 50, sort: "created_at", order: "desc" })).toEqual({});
    expect(parseWorklistSearch({ sort: "created_at", order: "asc" })).toEqual({ sort: "created_at", order: "asc" });
  });

  it("coerces numeric search text (TanStack parses JSON-looking values)", () => {
    expect(parseWorklistSearch({ q: 8900123 })).toEqual({ q: "8900123" });
  });

  it("serialises to API params with filters only when set", () => {
    const q = toApiQuery({ page: 2, status: "posted", q: "abc" });
    expect(q).toEqual({ ...DEFAULTS, page: 2, status: "posted", q: "abc" });
    expect(queryKeyString(q)).toBe(queryKeyString({ q: "abc", status: "posted", ...DEFAULTS, page: 2 }));
  });
});
