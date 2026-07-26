import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import ReactECharts from "echarts-for-react";
import Panel from "./Panel";
import type { RailwayEvent } from "@/types/railway";

interface Props {
  events: RailwayEvent[];
  className?: string;
}

const SECTIONS = [
  { id: "K099", x: 1, label: "K099" },
  { id: "K100", x: 2, label: "K100" },
  { id: "K105", x: 3, label: "K105" },
  { id: "K110", x: 4, label: "K110" },
  { id: "K125", x: 5, label: "K125" },
];

const LEVEL_DOT: Record<string, string> = {
  紧急告警: "#dc2626",
  重要告警: "#d97706",
  一般告警: "#0066ff",
};

function getSectionAlerts(section: string, events: RailwayEvent[]) {
  return events.filter((e) => e.install_position.includes(section.replace("K", "K+")));
}

function getWorstLevel(alerts: RailwayEvent[]): string {
  if (alerts.some((a) => a.alarm_level === "紧急告警")) return "紧急告警";
  if (alerts.some((a) => a.alarm_level === "重要告警")) return "重要告警";
  if (alerts.some((a) => a.alarm_level === "一般告警")) return "一般告警";
  return "normal";
}

export default function RailwayMap({ events, className = "" }: Props) {
  const navigate = useNavigate();

  const sectionData = useMemo(() => {
    return SECTIONS.map((s) => {
      const alerts = getSectionAlerts(s.id, events);
      const level = getWorstLevel(alerts);
      const color = LEVEL_DOT[level] || "#059669";
      const deviceCount = new Set(events.filter((e) => e.install_position.includes(s.id)).map((e) => e.device_id)).size || 1;
      return { ...s, alerts, level, color, deviceCount };
    });
  }, [events]);

  const option = useMemo(() => {
    const upData = sectionData.map((s) => [s.x, 2]);
    const downData = sectionData.map((s) => [s.x, 1]);

    return {
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(15, 23, 42, 0.92)",
        borderColor: "#334155",
        textStyle: { color: "#f8fafc", fontSize: 11 },
        formatter: (params: { dataIndex: number; seriesIndex: number }) => {
          const s = sectionData[params.dataIndex];
          const track = params.seriesIndex === 0 ? "上行线" : "下行线";
          const levelText = s.level === "normal" ? "正常" : s.level;
          return `<b>${s.label} ${track}</b><br/>状态: ${levelText}<br/>活跃告警: ${s.alerts.length}`;
        },
      },
      grid: {
        left: "8%",
        right: "8%",
        top: 20,
        bottom: 30,
      },
      xAxis: {
        type: "value",
        min: 0.5,
        max: 5.5,
        show: false,
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 3,
        show: false,
      },
      series: [
        {
          name: "上行线",
          type: "scatter",
          symbolSize: 18,
          data: upData,
          itemStyle: {
            color: (params: { dataIndex: number }) => sectionData[params.dataIndex].color,
            borderColor: "#0066ff",
            borderWidth: 2,
          },
          label: {
            show: true,
            position: "top",
            distance: 12,
            formatter: (params: { dataIndex: number }) => {
              const s = sectionData[params.dataIndex];
              return `${s.label}\n上行线`;
            },
            color: "#475569",
            fontSize: 10,
            lineHeight: 14,
          },
          z: 10,
        },
        {
          name: "下行线",
          type: "scatter",
          symbolSize: 18,
          data: downData,
          itemStyle: {
            color: (params: { dataIndex: number }) => sectionData[params.dataIndex].color,
            borderColor: "#0066ff",
            borderWidth: 2,
          },
          label: {
            show: true,
            position: "bottom",
            distance: 12,
            formatter: (params: { dataIndex: number }) => {
              const s = sectionData[params.dataIndex];
              return `下行线\n${s.label}`;
            },
            color: "#475569",
            fontSize: 10,
            lineHeight: 14,
          },
          z: 10,
        },
        {
          name: "上行轨道",
          type: "line",
          symbol: "none",
          data: upData,
          lineStyle: { color: "#e2e8f0", width: 3 },
          z: 1,
        },
        {
          name: "下行轨道",
          type: "line",
          symbol: "none",
          data: downData,
          lineStyle: { color: "#e2e8f0", width: 3 },
          z: 1,
        },
      ],
      animationDuration: 800,
      animationEasing: "cubicInOut",
    };
  }, [sectionData]);

  const onEvents = useMemo(() => ({
    click: (params: { dataIndex: number; seriesIndex: number }) => {
      if (params.dataIndex != null && params.seriesIndex < 2) {
        const s = sectionData[params.dataIndex];
        navigate(`/alerts?section=${s.id}`);
      }
    },
  }), [sectionData, navigate]);

  return (
    <Panel title="线路态势总览" code="RAILWAY · MAP" className={`h-48 ${className}`}>
      <ReactECharts
        option={option}
        style={{ height: "100%", width: "100%", cursor: "pointer" }}
        onEvents={onEvents}
      />
    </Panel>
  );
}
