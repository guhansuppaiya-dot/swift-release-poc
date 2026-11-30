import type { CaseStatus } from "@/client/types.gen";
import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS, STATUS_TONE } from "@/lib/labels";

export function StatusBadge({ status }: { status: CaseStatus }) {
  return <Badge variant={STATUS_TONE[status]}>{STATUS_LABELS[status]}</Badge>;
}
