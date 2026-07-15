import ReactECharts from "echarts-for-react";
import Panel from "./Panel";
import type { DistributionDataPoint } from "@/types/railway";

interface Props {
  data: DistributionDataPoint[];
  className?: string;
}

const COLORS = ["#06B6D4", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#64748B"];

export default function RoseChart({ data, className = "" }: Props) {
  const option = {
    tooltip: {
      trigger: "item",
      backgroundColor: "#1A2F50",
      borderColor: "#2E4470",
      textStyle: { color: "#E5E7EB", fontSize: 11 },
      formatter: (params: { name: string; value: number; percent: number }) => {
        return `${params.name}<br/>数量: ${params.value}<br/>占比: ${params.percent}%`;
      },
    },
    legend: {
      orient: "vertical",
      right: 10,
      top: "center",
      textStyle: { color: "#9CA3AF", fontSize: 10 },
    },
    series: [
      {
        name: "异物类型",
        type: "pie",
        radius: [20, 80],
        center: ["40%", "50%"],
        roseType: "area",
        itemStyle: {
          borderRadius: 4,
          borderColor: "#1A2F50",
          borderWidth: 2,
        },
        label: {
          show: false,
        },
        data: data.map((item, index) => ({
          value: item.count,
          name: item.type,
          itemStyle: { color: COLORS[index % COLORS.length] },
        })),
      },
    ],
    animationDuration: 1000,
    animationEasing: "cubicInOut",
  };

  return (
    <Panel title="异物类型分布" code="TYPE · ROSE" className={`h-64 ${className}`}>
      <ReactECharts option={option} style={{ height: "100%", width: "100%" }} />
    </Panel>
  );
}
