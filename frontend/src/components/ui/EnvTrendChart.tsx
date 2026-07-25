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
      { offset: 0, color: rgba.replace("ALPHA", "0.3") },
      { offset: 1, color: rgba.replace("ALPHA", "0") },
    ],
  };
}

export default function EnvTrendChart({ data, className = "" }: Props) {
  const option = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "#1A2F50",
      borderColor: "#2E4470",
      textStyle: { color: "#E5E7EB", fontSize: 11 },
    },
    legend: {
      data: ["温度(℃)", "湿度(%)", "光照(lux)"],
      textStyle: { color: "#9CA3AF", fontSize: 10 },
      top: 0,
      right: 0,
    },
    grid: { left: "3%", right: "4%", bottom: "3%", top: "30px", containLabel: true },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: data.map((d) => d.time),
      axisLine: { lineStyle: { color: "#2E4470" } },
      axisLabel: { color: "#64748B", fontSize: 10 },
    },
    yAxis: [
      {
        type: "value",
        axisLine: { lineStyle: { color: "#2E4470" } },
        axisLabel: { color: "#64748B", fontSize: 10 },
        splitLine: { lineStyle: { color: "#2E4470", type: "dashed" as const } },
      },
      {
        type: "value",
        axisLine: { lineStyle: { color: "#2E4470" } },
        axisLabel: { color: "#64748B", fontSize: 10 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: "温度(℃)",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#06B6D4" },
        areaStyle: { color: areaGradient("rgba(6, 182, 212, ALPHA)") },
        data: data.map((d) => d.temperature),
      },
      {
        name: "湿度(%)",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: "#10B981" },
        areaStyle: { color: areaGradient("rgba(16, 185, 129, ALPHA)") },
        data: data.map((d) => d.humidity),
      },
      {
        name: "光照(lux)",
        type: "line",
        smooth: true,
        symbol: "none",
        yAxisIndex: 1,
        lineStyle: { width: 2, color: "#F59E0B" },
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
