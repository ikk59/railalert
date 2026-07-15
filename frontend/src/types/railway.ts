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

// 告警状态（可手工覆盖的值）
export type AlertStatus = "未确认" | "已确认";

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

// 巡检任务
export interface Inspection {
  id: string;
  title: string;
  rail_section: string;
  area: string;
  planned_start: string;
  planned_end: string;
  actual_start: string | null;
  actual_end: string | null;
  assignee_type: string;
  assignee_name: string;
  status: string;
  priority: string;
  progress: number;
  result: { issues_found: number; description: string; images_count: number } | null;
  created_at: string;
}

// 知识库条目（各 category 字段不同，使用索引签名容纳扩展字段）
export interface KnowledgeItem {
  id: string;
  title: string;
  category: string;
  tags: string[];
  description: string;
  status: string;
  [key: string]: string | string[] | number | null | undefined;
}

// 知识库集合
export interface KnowledgeCollection {
  devices: KnowledgeItem[];
  repairs: KnowledgeItem[];
  regulations: KnowledgeItem[];
  cases: KnowledgeItem[];
}

// 数据分析类型
export interface TrendDataPoint {
  time: string;
  total: number;
  紧急告警: number;
  重要告警: number;
  一般告警: number;
}

export interface DistributionDataPoint {
  type: string;
  count: number;
  percentage: number;
}

export interface LevelStatsDataPoint {
  level: string;
  count: number;
  percentage: number;
}

export interface AnalyticsSummary {
  totalAlerts: number;
  avgPerHour: number;
  peakHour: string;
  topType: string;
  criticalRate: number;
  todayDetections: number;
  todayAlerts: number;
  onlineDevices: number;
  totalDevices: number;
  onlineRate: number;
  avgConfidence: number;
}

export interface AnalyticsTrends {
  totalAlerts: number;
  todayDetections: number;
  onlineDevices: number;
  onlineRate: number;
  avgConfidence: number;
}

export interface DeviceRankData {
  name: string;
  count: number;
}

export interface EnvironmentDataPoint {
  time: string;
  temperature: number;
  humidity: number;
  light: number;
}

export interface AnalyticsData {
  trend: TrendDataPoint[];
  distribution: DistributionDataPoint[];
  levelStats: LevelStatsDataPoint[];
  topDevices: DeviceRankData[];
  environment: EnvironmentDataPoint[];
  summary: AnalyticsSummary;
  trends: AnalyticsTrends;
}