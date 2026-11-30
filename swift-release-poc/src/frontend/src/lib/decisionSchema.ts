import { z } from "zod";

/** Mirrors the server rules for data-model.md DecisionRequest (research R7). */
export const REASON_MIN = 10;
export const REASON_MAX = 1000;

export const decisionSchema = z
  .object({
    decision: z.enum(["approve", "reject", "sqa_review"], { error: "Choose a decision." }),
    reason: z.string().max(REASON_MAX, `Reason must be at most ${REASON_MAX} characters.`),
    version: z.number().int().min(1),
  })
  .superRefine((value, ctx) => {
    if (value.decision !== "approve" && value.reason.trim().length < REASON_MIN) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: `Enter a reason of at least ${REASON_MIN} characters for this decision.`,
      });
    }
  });

export type DecisionFormInput = z.input<typeof decisionSchema>;
export type DecisionFormValues = z.output<typeof decisionSchema>;

/** Form values -> API body (trimmed reason, empty -> null). */
export function toDecisionBody(v: DecisionFormValues) {
  const reason = v.reason.trim();
  return { decision: v.decision, reason: reason || null, version: v.version };
}
