import ReactECharts from "echarts-for-react";
import Panel from "./Panel";
import type { LevelStatsDataPoint } from "@/types/railway";

interface Props {
  data: LevelStatsDataPoint[];
  className?: string;
}

const LEVEL_COLORS: Record<string, string> = {
  紧急告警: "#EF4444",
  重要告警: "#F97316",
  一般告警: "#FBBF24",
};

export default function PyramidChart({ data, className = "" }: Props) {
  // 按等级排序：紧急 -> 重要 -> 一般（从上到下）
  const sortedData = [...data].sort((a, b) => {
    const order: Record<string, number> = { 紧急告警: 0, 重要告警: 1, 一般告警: 2 };
    return (order[a.level] ?? 3) - (order[b.level] ?? 3);
  });

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  const option = {
    tooltip: {
      trigger: "item",
      backgroundColor: "#1A2F50",
      borderColor: "#2E4470",
      textStyle: { color: "#E5E7EB", fontSize: 11 },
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
        color: "#9CA3AF",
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
            color: LEVEL_COLORS[d.level] || "#64748B",
            borderRadius: [0, 4, 4, 0],
          },
        })),
        barWidth: "60%",
        label: {
          show: true,
          position: "right",
          color: "#9CA3AF",
          fontSize: 10,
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
