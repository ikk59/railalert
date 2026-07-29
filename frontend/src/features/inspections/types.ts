export type TrackLineType = "上行线" | "下行线";
export type PatrolRoleType = "WORKER" | "DRONE" | "TRAIN" | "WARNING";
export type TaskStatus = "已完成" | "执行中" | "待指派" | "异常";

export interface PatrolTask {
  id: string;
  lineType: TrackLineType;
  status: TaskStatus;
  mileageRange: string;
  intervalDist: string;
  durationStr: string;
  assigneeName: string;
  roleType: PatrolRoleType;
  lat: number;
  lng: number;
  batteryPct?: number;
  speedKmH?: number;
  tempC?: number;
  signalStrength?: string;
}

export interface InspectionEquipment {
  id: string;
  name: string;
  desc: string;
  statusTag: "已挂载" | "探伤中" | "已指派" | "待维护";
  statusColor: "blue" | "amber" | "emerald" | "slate";
}

export interface GanttScheduleItem {
  id: string;
  trackLabel: string;
  lineName: string;
  workerName: string;
  startTime: string;
  endTime: string;
  colorClass: string;
  startPercent: number;
  widthPercent: number;
  isAlert?: boolean;
}

export interface AgentSuggestion {
  id: string;
  title: string;
  category: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  content: string;
  status: "PENDING" | "APPLIED" | "DISMISSED";
  actionType: string;
  railSection?: string;
  suggestedAction?: string;
}
