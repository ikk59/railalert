// 铁路轨道异物检测事件 — 数据模型
export interface RailwayEvent {
  device_id: string;
  device_name: string;
  install_position: string;
  rail_section: string;
  detect_event: string;
  foreign_body_type?: string;
  foreign_body_size?: string;
  foreign_body_position?: string;
  algorithm_version: string;
  alarm_id: string;
  alarm_level: "紧急告警" | "重要告警" | "一般告警" | string;
  alarm_status: "未确认" | "已确认" | string;
  env_temperature: string;
  env_humidity: string;
  light_intensity: string;
  device_status: "online" | "offline" | string;
  server_time: string;
  timestamp: number;
  confidence: number;
}

// 连接状态
export type ConnStatus = "connected" | "connecting" | "disconnected";

// 告警等级配色映射
export const LEVEL_COLORS: Record<string, { dot: string; text: string; bar: string }> = {
  紧急告警: { dot: "#ef4444", text: "#ef4444", bar: "#ef4444" },
  重要告警: { dot: "#f97316", text: "#f97316", bar: "#f97316" },
  一般告警: { dot: "#fbbf24", text: "#fbbf24", bar: "#fbbf24" },
};

export const LEVEL_LABEL: Record<string, string> = {
  紧急告警: "紧急",
  重要告警: "重要",
  一般告警: "一般",
};

// 导航菜单项
export interface NavItem {
  path: string;
  label: string;
  code: string;
}