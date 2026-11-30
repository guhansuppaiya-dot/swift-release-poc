import { decisionSchema, toDecisionBody } from "@/lib/decisionSchema";

const ok = (v: object) => decisionSchema.safeParse(v).success;
const issues = (v: object) =>
  (decisionSchema.safeParse(v).error?.issues ?? []).map((i) => i.path.join("."));

describe("decision schema (data-model.md DecisionRequest)", () => {
  it("requires a decision", () => {
    expect(issues({ reason: "", version: 1 })).toContain("decision");
    expect(ok({ decision: "maybe", reason: "", version: 1 })).toBe(false);
  });

  it("allows approve without a reason, up to 1000 characters", () => {
    expect(ok({ decision: "approve", reason: "", version: 1 })).toBe(true);
    expect(ok({ decision: "approve", reason: "x".repeat(1000), version: 1 })).toBe(true);
    expect(issues({ decision: "approve", reason: "x".repeat(1001), version: 1 })).toContain("reason");
  });

  it.each(["reject", "sqa_review"])("requires 10-1000 trimmed characters for %s", (decision) => {
    expect(issues({ decision, reason: "", version: 1 })).toContain("reason");
    expect(issues({ decision, reason: "   short    ", version: 1 })).toContain("reason");
    expect(ok({ decision, reason: "Out of spec viscosity", version: 1 })).toBe(true);
    expect(issues({ decision, reason: "x".repeat(1001), version: 1 })).toContain("reason");
  });

  it("carries the version through and trims the body", () => {
    const parsed = decisionSchema.parse({ decision: "reject", reason: "  Out of spec value  ", version: 3 });
    expect(toDecisionBody(parsed)).toEqual({ decision: "reject", reason: "Out of spec value", version: 3 });
    expect(toDecisionBody({ decision: "approve", reason: "  ", version: 2 })).toEqual({
      decision: "approve",
      reason: null,
      version: 2,
    });
    expect(ok({ decision: "approve", reason: "", version: 0 })).toBe(false);
  });
});
