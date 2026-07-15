import ReactECharts from "echarts-for-react";
import Panel from "./Panel";
import type { TrendDataPoint } from "@/types/railway";

interface Props {
  data: TrendDataPoint[];
  className?: string;
}

export default function AreaTrendChart({ data, className = "" }: Props) {
  const option = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "#1A2F50",
      borderColor: "#2E4470",
      textStyle: { color: "#E5E7EB", fontSize: 11 },
    },
    legend: {
      data: ["紧急告警", "重要告警", "一般告警"],
      textStyle: { color: "#9CA3AF", fontSize: 10 },
      top: 0,
      right: 0,
    },
    grid: {
      left: "3%",
      right: "4%",
      bottom: "3%",
      top: "30px",
      containLabel: true,
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: data.map((d) => d.time),
      axisLine: { lineStyle: { color: "#2E4470" } },
      axisLabel: { color: "#64748B", fontSize: 10 },
    },
    yAxis: {
      type: "value",
      axisLine: { lineStyle: { color: "#2E4470" } },
      axisLabel: { color: "#64748B", fontSize: 10 },
      splitLine: { lineStyle: { color: "#2E4470", type: "dashed" } },
    },
    series: [
      {
        name: "紧急告警",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#EF4444" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(239, 68, 68, 0.4)" },
              { offset: 1, color: "rgba(239, 68, 68, 0)" },
            ],
          },
        },
        data: data.map((d) => d.紧急告警),
      },
      {
        name: "重要告警",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#F97316" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(249, 115, 22, 0.4)" },
              { offset: 1, color: "rgba(249, 115, 22, 0)" },
            ],
          },
        },
        data: data.map((d) => d.重要告警),
      },
      {
        name: "一般告警",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#FBBF24" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(251, 191, 36, 0.4)" },
              { offset: 1, color: "rgba(251, 191, 36, 0)" },
            ],
          },
        },
        data: data.map((d) => d.一般告警),
      },
    ],
    animationDuration: 1000,
    animationEasing: "cubicInOut",
  };

  return (
    <Panel title="告警频率趋势" code="ALERT · TREND" className={`h-64 ${className}`}>
      <ReactECharts option={option} style={{ height: "100%", width: "100%" }} />
    </Panel>
  );
}
