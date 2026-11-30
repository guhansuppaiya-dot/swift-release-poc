import { formatLocal, formatLocalWithZone, formatNumber } from "@/lib/format";

describe("format", () => {
  const iso = "2026-11-28T08:35:00Z";

  it("shows UTC times in the given zone", () => {
    expect(formatLocal(iso, "UTC")).toBe("28 Nov 2026 08:35");
    expect(formatLocal(iso, "Asia/Kolkata")).toBe("28 Nov 2026 14:05");
    expect(formatLocal(iso, "America/New_York")).toBe("28 Nov 2026 03:35");
  });

  it("adds a zone abbreviation", () => {
    expect(formatLocalWithZone(iso, "UTC")).toBe("28 Nov 2026 08:35 UTC");
    expect(formatLocalWithZone(iso, "America/New_York")).toMatch(/03:35 (EST|GMT-5)$/);
  });

  it("formats numbers and nulls", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(undefined)).toBe("—");
    expect(formatNumber(1.23456)).toMatch(/^1[.,]235$/);
  });
});
