import ReactECharts from "echarts-for-react";
import Panel from "./Panel";
import type { EnvironmentDataPoint } from "@/types/railway";

interface Props {
  data: EnvironmentDataPoint[];
  className?: string;
}

function areaGradient(rgba: string) {
  return {
    type: "linear" as const,
    x: 0, y: 0, x2: 0, y2: 1,
    colorStops: [
      { offset: 0, color: rgba.replace("ALPHA", "0.2") },
      { offset: 1, color: rgba.replace("ALPHA", "0") },
    ],
  };
}

export default function EnvTrendChart({ data, className = "" }: Props) {
  const option = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(15, 23, 42, 0.92)",
      borderColor: "#334155",
      textStyle: { color: "#f8fafc", fontSize: 11 },
    },
    legend: {
      data: ["温度(℃)", "湿度(%)", "光照(lux)"],
      textStyle: { color: "#475569", fontSize: 11 },
      top: 0,
      right: 0,
    },
    grid: { left: "3%", right: "4%", bottom: "3%", top: "30px", containLabel: true },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: data.map((d) => d.time),
      axisLine: { lineStyle: { color: "#94a3b8" } },
      axisLabel: { color: "#64748b", fontSize: 10 },
      splitLine: { show: false },
    },
    yAxis: [
      {
        type: "value",
        axisLine: { show: false },
        axisLabel: { color: "#64748b", fontSize: 10 },
        splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" as const } },
      },
      {
        type: "value",
        axisLine: { show: false },
        axisLabel: { color: "#64748b", fontSize: 10 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: "温度(℃)",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#0066ff" },
        areaStyle: { color: areaGradient("rgba(0, 102, 255, ALPHA)") },
        data: data.map((d) => d.temperature),
      },
      {
        name: "湿度(%)",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#059669" },
        areaStyle: { color: areaGradient("rgba(5, 150, 105, ALPHA)") },
        data: data.map((d) => d.humidity),
      },
      {
        name: "光照(lux)",
        type: "line",
        smooth: true,
        symbol: "none",
        yAxisIndex: 1,
        lineStyle: { width: 2, color: "#d97706" },
        data: data.map((d) => d.light),
      },
    ],
    animationDuration: 1000,
    animationEasing: "cubicInOut",
  };

  return (
    <Panel title="环境参数趋势" code="ENV · T/H/L" className={`h-64 ${className}`} right={<span>近 20 条</span>}>
      <ReactECharts option={option} style={{ height: "100%", width: "100%" }} />
    </Panel>
  );
}
