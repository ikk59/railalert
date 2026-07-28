import { useEffect, useMemo, useState } from "react";
import ReactECharts from "echarts-for-react";
import Panel from "@/components/ui/Panel";
import type { Inspection, SchedulingData } from "@/types/railway";
import { parseDt } from "@/utils/format";

type TimeRange = "1d" | "3d" | "7d";

interface Props {
  tasks: Inspection[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
  scheduling?: SchedulingData | null;
}

const STATUS_COLORS: Record<string, string> = {
  "待执行": "#0066ff",
  "执行中": "#059669",
  "已完成": "#94a3b8",
  "已取消": "#dc2626",
};

const RANGE_OPTIONS: { value: TimeRange; label: string }[] = [
  { value: "1d", label: "1天" },
  { value: "3d", label: "3天" },
  { value: "7d", label: "7天" },
];

const HOUR = 3600_000;
const DAY = 86400_000;

function getTimeWindow(range: TimeRange): [number, number] {
  const now = Date.now();
  switch (range) {
    case "1d": return [now - 8 * HOUR, now + 16 * HOUR];
    case "3d": return [now - DAY, now + 2 * DAY];
    case "7d": return [now - 2 * DAY, now + 5 * DAY];
  }
}

function extractResources(tasks: Inspection[]): string[] {
  const drones: string[] = [];
  const humans: string[] = [];
  const seen = new Set<string>();
  for (const t of tasks) {
    if (seen.has(t.assignee_name)) continue;
    seen.add(t.assignee_name);
    if (t.assignee_type === "无人机") drones.push(t.assignee_name);
    else humans.push(t.assignee_name);
  }
  return [...drones.sort(), ...humans.sort()];
}

function extractSectionAbbrev(area: string): string {
  const m = /K(\d{3})/.exec(area);
  return m ? `K${m[1]}` : "";
}

function countTasksPerResource(tasks: Inspection[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of tasks) {
    counts[t.assignee_name] = (counts[t.assignee_name] || 0) + 1;
  }
  return counts;
}

export default function InspectionGantt({
  tasks,
  selectedId,
  onSelect,
  timeRange,
  onTimeRangeChange,
  scheduling,
}: Props) {
  const [now, setNow] = useState(() => Date.now());
  const resources = useMemo(() => extractResources(tasks), [tasks]);
  const taskCounts = useMemo(() => countTasksPerResource(tasks), [tasks]);
  const [rangeStart, rangeEnd] = useMemo(() => getTimeWindow(timeRange), [timeRange]);
  const barHeight = 36;
  const height = Math.max(220, resources.length * 42 + 80);

  const sectionAlertDensity = useMemo(() => {
    if (!scheduling?.recommendations) return [];
    const maxAlerts = Math.max(...scheduling.recommendations.map((r) => r.alert_count), 1);
    return scheduling.recommendations.map((r) => ({
      section: r.rail_section,
      density: r.alert_count / maxAlerts,
      count: r.alert_count,
    }));
  }, [scheduling]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const start = parseDt(t.planned_start).getTime();
      const end = parseDt(t.planned_end).getTime();
      return start < rangeEnd && end > rangeStart;
    });
  }, [tasks, rangeStart, rangeEnd]);

  const seriesData = useMemo(() => {
    return filteredTasks.map((t) => {
      const resIdx = resources.indexOf(t.assignee_name);
      const sectionAbbr = extractSectionAbbrev(t.area);
      const isAgentGenerated = t.id.startsWith("APPROVED-");
      return [
        parseDt(t.planned_start).getTime(),
        parseDt(t.planned_end).getTime(),
        resIdx,
        t.id,
        t.status,
        t.progress,
        t.title,
        t.rail_section,
        t.assignee_name,
        sectionAbbr,
        isAgentGenerated ? 1 : 0,
      ];
    });
  }, [filteredTasks, resources]);

  const option = useMemo(() => {
    return {
      tooltip: {
        backgroundColor: "rgba(15, 23, 42, 0.92)",
        borderColor: "#334155",
        textStyle: { color: "#f8fafc", fontSize: 11 },
        formatter: (params: { value: (string | number)[] }) => {
          const v = params.value;
          const start = new Date(v[0] as number);
          const end = new Date(v[1] as number);
          const fmt = (d: Date) =>
            `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
          const source = v[10] ? "Agent 生成" : "手动创建";
          return [
            `<b>${v[6]}</b>`,
            `区段: ${v[7]}`,
            `执行人: ${v[8]}`,
            `状态: ${v[4]}`,
            `时间: ${fmt(start)} → ${fmt(end)}`,
            `来源: ${source}`,
          ].join("<br/>");
        },
      },
      grid: {
        left: 120,
        right: 20,
        top: 16,
        bottom: 30,
      },
      xAxis: {
        type: "time",
        min: rangeStart,
        max: rangeEnd,
        axisLine: { lineStyle: { color: "#e2e8f0" } },
        axisLabel: {
          color: "#64748b",
          fontSize: 10,
          formatter: (val: number) => {
            const d = new Date(val);
            return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:00`;
          },
        },
        splitLine: { show: true, lineStyle: { color: "#f1f5f9", type: "dashed" } },
      },
      yAxis: {
        type: "category",
        data: resources.map((r) => {
          const count = taskCounts[r] || 0;
          return count >= 4 ? `${r} (${count})` : `${r} (${count})`;
        }),
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: (value: string) => {
            const m = /\((\d+)\)/.exec(value);
            if (m && +m[1] >= 4) return "#dc2626";
            return "#475569";
          },
          fontSize: 12,
          fontWeight: (value: string) => {
            const m = /\((\d+)\)/.exec(value);
            if (m && +m[1] >= 4) return "bold" as const;
            return "normal" as const;
          },
        },
        splitLine: { show: false },
      },
      series: [
        {
          type: "custom",
          data: seriesData,
          encode: { x: [0, 1], y: 2 },
          renderItem: (params: { coord: number[]; size: number[]; dataIndex: number }, api: { coord: (v: number[]) => number[] }) => {
            const d = seriesData[params.dataIndex];
            if (!d) return {};
            const startCoord = api.coord([d[0] as number, d[2] as number]);
            const endCoord = api.coord([d[1] as number, d[2] as number]);
            const barTop = startCoord[1] - barHeight / 2;
            const totalWidth = endCoord[0] - startCoord[0];
            const status = d[4] as string;
            const progress = d[5] as number;
            const color = STATUS_COLORS[status] || "#94a3b8";
            const isSelected = d[3] === selectedId;
            const sectionAbbr = d[9] as string;
            const isAgentGenerated = d[10] === 1;

            const children: { type: string; shape?: Record<string, number>; style?: Record<string, unknown> }[] = [];

            if (status === "已取消") {
              children.push({
                type: "rect",
                shape: { x: startCoord[0], y: barTop, width: Math.max(totalWidth, 2), height: barHeight },
                style: {
                  fill: "transparent",
                  stroke: color,
                  lineWidth: 1.5,
                  lineDash: [4, 3],
                  opacity: 0.4,
                },
              });
            } else if (status === "执行中" && progress > 0 && progress < 100) {
              const doneWidth = totalWidth * (progress / 100);
              children.push(
                {
                  type: "rect",
                  shape: { x: startCoord[0], y: barTop, width: doneWidth, height: barHeight },
                  style: { fill: color, opacity: 1 },
                },
                {
                  type: "rect",
                  shape: { x: startCoord[0] + doneWidth, y: barTop, width: totalWidth - doneWidth, height: barHeight },
                  style: { fill: color, opacity: 0.3 },
                },
              );
            } else {
              children.push({
                type: "rect",
                shape: { x: startCoord[0], y: barTop, width: Math.max(totalWidth, 2), height: barHeight },
                style: {
                  fill: color,
                  opacity: status === "已完成" ? 0.6 : 1,
                },
              });
            }

            if (isSelected) {
              children.push({
                type: "rect",
                shape: { x: startCoord[0], y: barTop, width: Math.max(totalWidth, 2), height: barHeight },
                style: { fill: "transparent", stroke: "#0066ff", lineWidth: 2 },
              });
            }

            if (sectionAbbr && totalWidth > 40) {
              children.push({
                type: "text",
                style: {
                  text: sectionAbbr,
                  x: startCoord[0] + 4,
                  y: barTop + barHeight / 2,
                  fill: "#fff",
                  fontSize: 9,
                  fontFamily: "monospace",
                  textAlign: "left",
                  textVerticalAlign: "middle",
                },
              });
            }

            if (isAgentGenerated && totalWidth > 20) {
              children.push({
                type: "text",
                style: {
                  text: "",
                  x: startCoord[0] + totalWidth - 4,
                  y: barTop + 4,
                  fontSize: 10,
                  textAlign: "right",
                },
              });
            }

            return { type: "group", children };
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#dc2626", type: "dashed", width: 1.5 },
            data: [{ xAxis: now }],
            label: {
              formatter: "现在",
              color: "#dc2626",
              fontSize: 10,
            },
          },
        },
      ],
      animationDuration: 600,
      animationEasing: "cubicInOut",
    };
  }, [seriesData, resources, rangeStart, rangeEnd, selectedId, now, taskCounts]);

  const onEvents = useMemo(
    () => ({
      click: (params: { dataIndex?: number; seriesIndex?: number }) => {
        if (params.dataIndex != null && params.seriesIndex === 0) {
          const d = seriesData[params.dataIndex];
          if (d) {
            const id = d[3] as string;
            onSelect(id === selectedId ? null : id);
          }
        }
      },
    }),
    [onSelect, selectedId, seriesData],
  );

  const timeButtons = (
    <div className="flex gap-1">
      {RANGE_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onTimeRangeChange(opt.value)}
          className="px-2 py-0.5 font-mono text-[11px] rounded transition-colors"
          style={{
            background: timeRange === opt.value ? "#0066ff" : "#f1f5f9",
            color: timeRange === opt.value ? "#fff" : "#64748b",
            border: `1px solid ${timeRange === opt.value ? "#0066ff" : "#e2e8f0"}`,
          }}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  return (
    <Panel
      title="巡检排程"
      code="INSPECTION · GANTT"
      right={timeButtons}
      className=""
    >
      <ReactECharts
        option={option}
        style={{ height, width: "100%" }}
        onEvents={onEvents}
      />
      {sectionAlertDensity.length > 0 && (
        <div className="mt-2 px-3 pb-1">
          <div className="text-[10px] font-mono text-[#64748b] mb-1 uppercase tracking-wider">区段告警密度（近7天）</div>
          <div className="flex gap-1 flex-wrap">
            {sectionAlertDensity.map((item) => {
              const intensity = Math.max(0.15, item.density);
              const color = `rgba(220, 38, 38, ${intensity})`;
              return (
                <div
                  key={item.section}
                  className="px-2 py-1 rounded font-mono text-[11px] text-white flex items-center gap-1"
                  style={{ background: color }}
                  title={`${item.section}: ${item.count} 起告警`}
                >
                  <span>{item.section}</span>
                  <span className="opacity-70">{item.count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}
