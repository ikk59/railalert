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
  // 按数量降序排列，取前10
  const sortedData = [...data]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const option = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "#1A2F50",
      borderColor: "#2E4470",
      textStyle: { color: "#E5E7EB", fontSize: 11 },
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
      axisLine: { lineStyle: { color: "#2E4470" } },
      axisLabel: { color: "#64748B", fontSize: 10 },
      splitLine: { lineStyle: { color: "#2E4470", type: "dashed" } },
    },
    yAxis: {
      type: "category",
      data: sortedData.map((d) => d.name).reverse(),
      axisLine: { lineStyle: { color: "#2E4470" } },
      axisLabel: { color: "#9CA3AF", fontSize: 10 },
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
              { offset: 0, color: "#06B6D4" },
              { offset: 1, color: "#0891B2" },
            ],
          },
          borderRadius: [0, 4, 4, 0],
        },
        label: {
          show: true,
          position: "right",
          color: "#9CA3AF",
          fontSize: 10,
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
