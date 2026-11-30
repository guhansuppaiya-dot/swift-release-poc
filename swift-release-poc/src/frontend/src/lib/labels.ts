import type { Bucket, CaseStatus, Decision } from "@/client/types.gen";

/** data-model.md CaseStatus, in state-machine order, with display labels. */
export const STATUS_ORDER: CaseStatus[] = [
  "awaiting_decision",
  "sqa_review",
  "awaiting_signature",
  "posting",
  "posted",
  "posting_failed",
  "rejected",
];

export const STATUS_LABELS: Record<CaseStatus, string> = {
  awaiting_decision: "Awaiting decision",
  sqa_review: "SQA Review",
  awaiting_signature: "Awaiting signature",
  posting: "Posting",
  posted: "Posted",
  posting_failed: "Posting failed",
  rejected: "Rejected",
};

/** Badge style per status (text is always shown, colour is never the only signal). */
export const STATUS_TONE: Record<CaseStatus, "default" | "secondary" | "destructive" | "outline"> = {
  awaiting_decision: "default",
  sqa_review: "secondary",
  awaiting_signature: "secondary",
  posting: "outline",
  posted: "outline",
  posting_failed: "destructive",
  rejected: "destructive",
};

export const BUCKET_ORDER: Bucket[] = ["release", "exception", "sqa_review"];

export const BUCKET_LABELS: Record<Bucket, string> = {
  release: "Release",
  exception: "Exception",
  sqa_review: "SQA Review",
};

export const DECISION_LABELS: Record<Decision, string> = {
  approve: "Approve",
  reject: "Reject",
  sqa_review: "Send to SQA Review",
};
