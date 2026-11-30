import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { getCaseQueryKey, submitDecisionMutation } from "@/client/@tanstack/react-query.gen";
import type { CaseDetail, DecisionAck } from "@/client/types.gen";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { toApiError } from "@/lib/api";
import {
  type DecisionFormInput,
  type DecisionFormValues,
  decisionSchema,
  REASON_MAX,
  toDecisionBody,
} from "@/lib/decisionSchema";
import { DECISION_LABELS } from "@/lib/labels";

const DECISIONS = ["approve", "reject", "sqa_review"] as const;

/** Decision form (React Hook Form + Zod) posting to the mock endpoint (research R7). */
export function DecisionForm({ c }: { c: CaseDetail }) {
  const queryClient = useQueryClient();
  const form = useForm<DecisionFormInput, unknown, DecisionFormValues>({
    resolver: zodResolver(decisionSchema),
    defaultValues: { decision: undefined, reason: "", version: c.version },
  });
  const mutation = useMutation(submitDecisionMutation());
  const reason = form.watch("reason") ?? "";
  const error = mutation.isError ? toApiError(mutation.error) : null;

  const onSubmit = (values: DecisionFormValues) => {
    mutation.mutate({ path: { case_id: c.case_id }, body: toDecisionBody({ ...values, version: c.version }) });
  };

  const refresh = async () => {
    mutation.reset();
    await queryClient.invalidateQueries({ queryKey: getCaseQueryKey({ path: { case_id: c.case_id } }) });
  };

  return (
    <section aria-labelledby="decision-heading" className="bg-card space-y-4 rounded-lg border p-4">
      <div>
        <h2 id="decision-heading" className="text-lg font-semibold">
          Record decision
        </h2>
        <p className="text-muted-foreground text-sm">Preview only: decisions are not recorded.</p>
      </div>
      <Form {...form}>
        <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" aria-labelledby="decision-heading">
          <FormField
            control={form.control}
            name="decision"
            render={({ field }) => (
              <FormItem>
                <FormLabel id="decision-label">Decision</FormLabel>
                <FormControl>
                  <RadioGroup
                    aria-labelledby="decision-label"
                    value={field.value ?? ""}
                    onValueChange={field.onChange}
                    className="flex flex-wrap gap-4"
                  >
                    {DECISIONS.map((d) => (
                      <div key={d} className="flex items-center gap-2">
                        <RadioGroupItem value={d} id={`decision-${d}`} />
                        <Label htmlFor={`decision-${d}`} className="font-normal">
                          {DECISION_LABELS[d]}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="reason"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Reason</FormLabel>
                <FormControl>
                  <Textarea rows={4} maxLength={REASON_MAX} {...field} />
                </FormControl>
                <div className="flex justify-between gap-2">
                  <FormMessage />
                  <span className="text-muted-foreground ml-auto text-xs tabular-nums" aria-live="polite">
                    {reason.length}/{REASON_MAX}
                  </span>
                </div>
              </FormItem>
            )}
          />
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Submitting…" : "Submit decision"}
          </Button>
        </form>
      </Form>
      {mutation.isSuccess && <Ack ack={mutation.data} />}
      {error?.status === 409 ? (
        <div role="alert" className="border-destructive/40 bg-destructive/5 space-y-2 rounded-md border p-3 text-sm">
          <p>This case has changed. Refresh to continue.</p>
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            Refresh case
          </Button>
        </div>
      ) : error ? (
        <div role="alert" className="border-destructive/40 bg-destructive/5 rounded-md border p-3 text-sm">
          {error.detail}
        </div>
      ) : null}
    </section>
  );
}

function Ack({ ack }: { ack: DecisionAck }) {
  return (
    <p role="status" className="border-success/40 bg-success/5 rounded-md border p-3 text-sm">
      Decision {DECISION_LABELS[ack.decision]} received for lot {ack.inspection_lot} (preview, not recorded)
    </p>
  );
}
