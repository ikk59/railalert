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
      backgroundColor: "rgba(15, 23, 42, 0.92)",
      borderColor: "#334155",
      textStyle: { color: "#f8fafc", fontSize: 11 },
    },
    legend: {
      data: ["紧急告警", "重要告警", "一般告警"],
      textStyle: { color: "#475569", fontSize: 11 },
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
      axisLine: { lineStyle: { color: "#94a3b8" } },
      axisLabel: { color: "#64748b", fontSize: 10 },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value",
      axisLine: { show: false },
      axisLabel: { color: "#64748b", fontSize: 10 },
      splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } },
    },
    series: [
      {
        name: "紧急告警",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#dc2626" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(220, 38, 38, 0.25)" },
              { offset: 1, color: "rgba(220, 38, 38, 0)" },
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
        lineStyle: { width: 2, color: "#d97706" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(217, 119, 6, 0.25)" },
              { offset: 1, color: "rgba(217, 119, 6, 0)" },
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
        lineStyle: { width: 2, color: "#64748b" },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(100, 116, 139, 0.2)" },
              { offset: 1, color: "rgba(100, 116, 139, 0)" },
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
