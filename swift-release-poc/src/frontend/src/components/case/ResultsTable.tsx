import { CircleCheck, CircleX } from "lucide-react";
import type { InspectionResult } from "@/client/types.gen";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";

/** data-model.md InspectionResult rows; result shown as text + icon, never colour alone. */
export function ResultsTable({ results }: { results: InspectionResult[] }) {
  return (
    <section aria-labelledby="results-heading" className="bg-card rounded-lg border">
      <h2 id="results-heading" className="px-4 pt-4 text-lg font-semibold">
        Inspection results
      </h2>
      <Table aria-labelledby="results-heading">
        <TableCaption className="sr-only">Inspection results</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Characteristic</TableHead>
            <TableHead className="text-right">Lower limit</TableHead>
            <TableHead className="text-right">Upper limit</TableHead>
            <TableHead className="text-right">Value</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Result</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {results.map((r) => (
            <TableRow key={r.characteristic}>
              <TableCell className="font-medium">{r.characteristic}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.lower_limit)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.upper_limit)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatNumber(r.value)}</TableCell>
              <TableCell>{r.unit}</TableCell>
              <TableCell>
                {r.passed ? (
                  <span className="text-success inline-flex items-center gap-1 font-medium">
                    <CircleCheck aria-hidden className="size-4" /> Pass
                  </span>
                ) : (
                  <span className="text-destructive inline-flex items-center gap-1 font-medium">
                    <CircleX aria-hidden className="size-4" /> Fail
                  </span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
