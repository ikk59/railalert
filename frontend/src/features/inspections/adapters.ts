import type {
  DispatchTask,
  EquipmentItem,
  ScheduleEventData,
  InspectionRecommendation,
} from "@/types/railway";
import type {
  PatrolTask,
  InspectionEquipment,
  GanttScheduleItem,
  AgentSuggestion,
  TrackLineType,
  PatrolRoleType,
  TaskStatus,
} from "./types";
import { UPBOUND_LINE, DOWNBOUND_LINE, interpolateAlongLine } from "./lineGeometry";
import { timeStrToPercent } from "./scheduleTime";

function toTaskStatus(status: DispatchTask["status"]): TaskStatus {
  switch (status) {
    case "OnPatrol":
    case "Inspecting":
      return "执行中";
    case "Completed":
      return "已完成";
    case "Alert":
      return "异常";
    case "Waiting":
    default:
      return "待指派";
  }
}

const LINE_TOTAL_K = 120;

function parseK(value: string): number | null {
  const m = value.match(/K(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

export function adaptTask(t: DispatchTask): PatrolTask {
  const lineType: TrackLineType = t.line_direction === "Upbound" ? "上行线" : "下行线";
  const roleType: PatrolRoleType = t.subject_type === "Drone" ? "DRONE" : "WORKER";
  const line = lineType === "上行线" ? UPBOUND_LINE : DOWNBOUND_LINE;

  const originK = parseK(t.origin);
  const destK = parseK(t.destination);
  const progress = (t.progress_percent ?? 0) / 100;
  const lineT =
    originK !== null && destK !== null
      ? (originK + (destK - originK) * progress) / LINE_TOTAL_K
      : 0.5;
  const pos = interpolateAlongLine(line, lineT);

  return {
    id: t.id,
    lineType,
    status: toTaskStatus(t.status),
    mileageRange: `${t.origin} ~ ${t.destination}`,
    intervalDist: `${t.distance_km} km 区间`,
    durationStr: t.time_left,
    assigneeName: t.driver?.name ?? "",
    roleType,
    lat: pos.lat,
    lng: pos.lng,
    batteryPct: t.fuel_percent,
    speedKmH: t.speed_kmh,
    tempC: t.temperature_c,
    signalStrength: t.signal_quality,
  };
}

const EQUIPMENT_STATUS: Record<
  string,
  { tag: InspectionEquipment["statusTag"]; color: InspectionEquipment["statusColor"] }
> = {
  Loaded: { tag: "已挂载", color: "blue" },
  Scanning: { tag: "探伤中", color: "amber" },
  Assigned: { tag: "已指派", color: "emerald" },
  Pending: { tag: "待维护", color: "slate" },
};

export function adaptEquipment(e: EquipmentItem): InspectionEquipment {
  const m = EQUIPMENT_STATUS[e.status] ?? EQUIPMENT_STATUS.Pending;
  return {
    id: e.id,
    name: e.code,
    desc: e.label,
    statusTag: m.tag,
    statusColor: m.color,
  };
}

const SCHEDULE_COLOR: Record<string, string> = {
  blue: "bg-blue-100 border-blue-400 text-blue-900",
  cyan: "bg-cyan-100 border-cyan-400 text-cyan-900",
  lime: "bg-lime-100 border-lime-400 text-lime-900",
  orange: "bg-orange-100 border-orange-400 text-orange-900",
};

export function adaptSchedule(s: ScheduleEventData): GanttScheduleItem {
  const startPercent = timeStrToPercent(s.start_time);
  const endPercent = timeStrToPercent(s.end_time);
  return {
    id: s.id,
    trackLabel: s.subject_id,
    lineName: s.title,
    workerName: s.assignee_name ?? "",
    startTime: s.start_time,
    endTime: s.end_time,
    colorClass: SCHEDULE_COLOR[s.color] ?? SCHEDULE_COLOR.blue,
    startPercent,
    widthPercent: Math.max(0, endPercent - startPercent),
    isAlert: s.priority === "高",
  };
}

const URGENCY_PRIORITY: Record<string, AgentSuggestion["priority"]> = {
  high: "HIGH",
  medium: "MEDIUM",
  low: "LOW",
};

export function adaptSuggestion(
  r: InspectionRecommendation,
  idx: number,
): AgentSuggestion {
  return {
    id: `sug-${r.rail_section}-${idx}`,
    title: `${r.rail_section} · ${r.suggested_action}`,
    category: "智能调度 Agent",
    priority: URGENCY_PRIORITY[r.urgency] ?? "MEDIUM",
    content: `${r.reason}。建议：${r.suggested_action}`,
    status: "PENDING",
    actionType: r.suggested_action,
    railSection: r.rail_section,
    suggestedAction: r.suggested_action,
  };
}

export function deriveSuggestions(tasks: PatrolTask[]): AgentSuggestion[] {
  const actionable: AgentSuggestion[] = [];
  const routine: AgentSuggestion[] = [];

  for (const task of tasks) {
    const battery = task.batteryPct ?? 100;

    if (task.roleType === "DRONE" && battery < 45 && task.status !== "已完成") {
      actionable.push({
        id: `dyn-battery-${task.id}`,
        title: `${task.assigneeName} 续航预警`,
        category: "安全研判 Agent",
        priority: battery < 30 ? "HIGH" : "MEDIUM",
        content: `${task.assigneeName} 当前电量 ${battery}%，作业于 ${task.mileageRange}。建议在天窗期内就近降落更换电池，并调配备用单元接替巡检。`,
        status: "PENDING",
        actionType: "BATTERY_SWAP",
        railSection: task.lineType,
        suggestedAction: "调配降落换电",
      });
    } else if (task.status === "待指派") {
      actionable.push({
        id: `dyn-assign-${task.id}`,
        title: `${task.assigneeName} 任务待指派`,
        category: "巡检排班 Agent",
        priority: "MEDIUM",
        content: `${task.mileageRange} 区间巡检任务尚未指派作业单元，建议结合当前天窗窗口与人员负荷尽快确认排班。`,
        status: "PENDING",
        actionType: "CONFIRM_ASSIGNMENT",
        railSection: task.lineType,
        suggestedAction: "确认作业排班",
      });
    } else if (task.status === "执行中") {
      routine.push({
        id: `dyn-progress-${task.id}`,
        title: `${task.assigneeName} 巡检推进中`,
        category: "安全研判 Agent",
        priority: "LOW",
        content: `${task.assigneeName} 正在 ${task.mileageRange} 执行巡检，建议持续监控通信链路与轨温参量，发现异常即时上报。`,
        status: "PENDING",
        actionType: "MONITOR_PROGRESS",
        railSection: task.lineType,
        suggestedAction: "保持链路监控",
      });
    } else if (task.status === "已完成") {
      routine.push({
        id: `dyn-review-${task.id}`,
        title: `${task.assigneeName} 作业归档复检`,
        category: "巡检排班 Agent",
        priority: "LOW",
        content: `${task.mileageRange} 区间巡检已完成，建议归档作业记录，并将本区段纳入下一周期重点复检计划。`,
        status: "PENDING",
        actionType: "ARCHIVE_REVIEW",
        railSection: task.lineType,
        suggestedAction: "归档并安排复检",
      });
    }
  }

  const sections: TrackLineType[] = ["上行线", "下行线"];
  for (const section of sections) {
    const active = tasks.filter(
      (t) => t.lineType === section && t.status === "执行中",
    );
    if (active.length > 2) {
      actionable.push({
        id: `dyn-density-${section}`,
        title: `${section}多单元并行作业`,
        category: "智能调度 Agent",
        priority: "MEDIUM",
        content: `${section}当前有 ${active.length} 个单元同时巡检，建议错峰协调作业间隔，规避天窗冲突与相互干扰。`,
        status: "PENDING",
        actionType: "COORDINATE_INTERVALS",
        railSection: section,
        suggestedAction: "协调作业间隔",
      });
    }
  }

  return [...actionable, ...routine.slice(0, 3)];
}
