import ReactECharts from "echarts-for-react";
import Panel from "./Panel";

interface DeviceData {
  name: string;
  count: number;
}

interface Props {
  data: DeviceData[];
  className?: string;
}

export default function TopDeviceChart({ data, className = "" }: Props) {
  const sortedData = [...data]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const option = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(15, 23, 42, 0.92)",
      borderColor: "#334155",
      textStyle: { color: "#f8fafc", fontSize: 11 },
      axisPointer: { type: "shadow" },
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
      axisLine: { show: false },
      axisLabel: { color: "#64748b", fontSize: 10 },
      splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } },
    },
    yAxis: {
      type: "category",
      data: sortedData.map((d) => d.name).reverse(),
      axisLine: { lineStyle: { color: "#94a3b8" } },
      axisLabel: { color: "#475569", fontSize: 10 },
      axisTick: { show: false },
    },
    series: [
      {
        type: "bar",
        data: sortedData.map((d) => d.count).reverse(),
        barWidth: "60%",
        itemStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 1, y2: 0,
            colorStops: [
              { offset: 0, color: "#0066ff" },
              { offset: 1, color: "#0052cc" },
            ],
          },
          borderRadius: [0, 4, 4, 0],
        },
        label: {
          show: true,
          position: "right",
          color: "#475569",
          fontSize: 11,
        },
      },
    ],
    animationDuration: 1000,
    animationEasing: "cubicInOut",
  };

  return (
    <Panel title="Top 10 告警设备" code="DEVICE · RANK" className={`h-64 ${className}`}>
      <ReactECharts option={option} style={{ height: "100%", width: "100%" }} />
    </Panel>
  );
}
