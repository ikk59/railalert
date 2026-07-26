import ReactECharts from "echarts-for-react";
import Panel from "./Panel";
import type { LevelStatsDataPoint } from "@/types/railway";

interface Props {
  data: LevelStatsDataPoint[];
  className?: string;
}

const LEVEL_COLORS: Record<string, string> = {
  紧急告警: "#dc2626",
  重要告警: "#d97706",
  一般告警: "#64748b",
};

export default function PyramidChart({ data, className = "" }: Props) {
  const sortedData = [...data].sort((a, b) => {
    const order: Record<string, number> = { 紧急告警: 0, 重要告警: 1, 一般告警: 2 };
    return (order[a.level] ?? 3) - (order[b.level] ?? 3);
  });

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  const option = {
    tooltip: {
      trigger: "item",
      backgroundColor: "rgba(15, 23, 42, 0.92)",
      borderColor: "#334155",
      textStyle: { color: "#f8fafc", fontSize: 11 },
      formatter: (params: { name: string; value: number }) => {
        const item = data.find((d) => d.level === params.name);
        return `${params.name}<br/>数量: ${params.value}<br/>占比: ${item?.percentage ?? 0}%`;
      },
    },
    grid: {
      left: "3%",
      right: "10%",
      bottom: "3%",
      top: "10px",
      containLabel: true,
    },
    xAxis: {
      type: "value",
      max: maxCount * 1.2,
      axisLine: { show: false },
      axisLabel: { show: false },
      splitLine: { show: false },
    },
    yAxis: {
      type: "category",
      data: sortedData.map((d) => d.level),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: "#475569",
        fontSize: 11,
        formatter: (value: string) => value.replace("告警", ""),
      },
    },
    series: [
      {
        type: "bar",
        data: sortedData.map((d) => ({
          value: d.count,
          itemStyle: {
            color: LEVEL_COLORS[d.level] || "#94a3b8",
            borderRadius: [0, 4, 4, 0],
          },
        })),
        barWidth: "60%",
        label: {
          show: true,
          position: "right",
          color: "#475569",
          fontSize: 11,
          formatter: (params: { value: number }) => {
            const item = data.find((d) => d.count === params.value);
            return `${params.value} (${item?.percentage ?? 0}%)`;
          },
        },
      },
    ],
    animationDuration: 1000,
    animationEasing: "cubicInOut",
  };

  return (
    <Panel title="告警等级分布" code="LEVEL · PYRAMID" className={`h-64 ${className}`}>
      <ReactECharts option={option} style={{ height: "100%", width: "100%" }} />
    </Panel>
  );
}
