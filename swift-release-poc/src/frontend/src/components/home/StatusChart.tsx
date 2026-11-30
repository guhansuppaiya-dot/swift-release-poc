import { BarChart } from "echarts/charts";
import { AriaComponent, GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import ReactEChartsCore from "echarts-for-react/lib/core";
import { useMemo } from "react";
import type { StatusCount } from "@/client/types.gen";
import { STATUS_LABELS } from "@/lib/labels";
import { useResolvedTheme } from "@/store/ui";

// Tree-shaken ECharts (frontend matrix): one bar chart, SVG renderer, ARIA description on.
echarts.use([BarChart, GridComponent, TooltipComponent, AriaComponent, SVGRenderer]);

export function StatusChart({ data }: { data: StatusCount[] }) {
  const dark = useResolvedTheme() === "dark";
  const option = useMemo(() => {
    const text = dark ? "#e2e8f0" : "#334155";
    const grid = dark ? "#334155" : "#e2e8f0";
    return {
      aria: { enabled: true },
      animation: false,
      tooltip: { trigger: "axis" },
      grid: { left: 140, right: 24, top: 8, bottom: 24 },
      xAxis: { type: "value", axisLabel: { color: text }, splitLine: { lineStyle: { color: grid } } },
      yAxis: {
        type: "category",
        inverse: true,
        data: data.map((d) => STATUS_LABELS[d.status]),
        axisLabel: { color: text },
      },
      series: [
        {
          type: "bar",
          name: "Cases",
          data: data.map((d) => d.count),
          itemStyle: { color: dark ? "#94a3b8" : "#475569" },
          label: { show: true, position: "right", color: text },
        },
      ],
    };
  }, [data, dark]);
  return (
    <figure className="bg-card rounded-lg border p-4">
      <figcaption className="mb-2 font-medium">Cases by status</figcaption>
      <div role="img" aria-label={data.map((d) => `${STATUS_LABELS[d.status]}: ${d.count}`).join(", ")}>
        <ReactEChartsCore echarts={echarts} option={option} style={{ height: 280 }} opts={{ renderer: "svg" }} />
      </div>
    </figure>
  );
}
