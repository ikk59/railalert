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
  alarm_level: "紧急告警" | "重要告警" | "一般告警";
  alarm_status: AlertStatus;
  env_temperature: string;
  env_humidity: string;
  light_intensity: string;
  device_status: "online" | "offline";
  server_time: string;
  timestamp: number;
  confidence: number;
  agent_action?: AgentAction;
  agent_confidence?: number;
  agent_reasoning?: string;
  agent_source?: "rule" | "ai" | "system" | "orchestrator";
  agent_tool_calls?: ToolCallRecord[];
  agent_reasoning_steps?: ReasoningStep[];
  sub_decisions?: SubDecision[];
  decided_by?: "agent" | "human";
  review_status?: ReviewStatus;
  notes?: string;
  resolved_at?: string;
}

export interface ReasoningStep {
  title: string;
  content: string;
  agent_id?: string;
  agent_name?: string;
}

export interface SubDecision {
  agent_id: string;
  agent_name: string;
  output: Record<string, unknown>;
  tool_calls: ToolCallRecord[];
  reasoning_steps: ReasoningStep[];
  timestamp: string;
  duration_ms: number;
  status: string;
}

export interface AgentInfo {
  id: string;
  name: string;
  color: string;
  description: string;
  uses_llm: boolean;
}

export interface AgentMetric {
  id: string;
  name: string;
  color: string;
  description: string;
  role_title: string;
  quick_action_label: string;
  quick_prompt: string;
  metrics: { accuracy: string; latency: string; model: string };
  count: number;
  status: "active" | "idle" | "warning";
}

export interface PipelineProgressEvent {
  alarm_id: string;
  agent_id: string;
  agent_name: string;
  duration_ms: number;
  status: string;
}

// 告警状态（可手工覆盖的值）
export type AlertStatus = "未确认" | "已确认" | "已驳回" | "已忽略";

// Agent 建议动作
export type AgentAction = "confirm" | "ignore" | "escalate";

// 审批状态
export type ReviewStatus = "pending_review" | "approved" | "overridden" | "dismissed";

// 人工审批动作
export type ReviewAction = "approve" | "override" | "dismiss";

// Agent 决策记录
export interface AgentDecisionRecord {
  id: string;
  alarm_id: string;
  source: "rule" | "ai" | "system" | "orchestrator";
  action: AgentAction;
  confidence: number;
  reasoning: string;
  tool_calls?: ToolCallRecord[];
  reasoning_steps?: ReasoningStep[];
  sub_decisions?: SubDecision[];
  agent_id?: string;
  human_action: ReviewAction | null;
  human_notes: string | null;
  created_at: string;
}

// Agent 统计数据
export interface AgentStats {
  today_total: number;
  pending_review: number;
  approved: number;
  overridden: number;
  dismissed: number;
  rule_count: number;
  ai_count: number;
  avg_confidence: number;
  by_agent?: Record<string, number>;
}

// 连接状态
export type ConnStatus = "connected" | "connecting" | "disconnected";

// 告警等级配色映射
export const LEVEL_COLORS: Record<string, { dot: string; text: string; bar: string }> = {
  紧急告警: { dot: "#dc2626", text: "#dc2626", bar: "#dc2626" },
  重要告警: { dot: "#ea580c", text: "#ea580c", bar: "#ea580c" },
  一般告警: { dot: "#eab308", text: "#eab308", bar: "#eab308" },
};

export const LEVEL_LABEL: Record<string, string> = {
  紧急告警: "紧急",
  重要告警: "重要",
  一般告警: "一般",
};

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

// 巡检智能调度（Agent 规则引擎输出）
export interface SchedulingKpis {
  online_devices: number;
  total_devices: number;
  agent_monitoring: number;
  today_anomalies: number;
  pending_inspections: number;
}

export type SchedulingUrgency = "high" | "medium" | "low";

export interface InspectionRecommendation {
  rail_section: string;
  urgency: SchedulingUrgency;
  alert_count: number;
  level_breakdown: { 紧急告警: number; 重要告警: number; 一般告警: number };
  weighted_score: number;
  last_alert_at: string | null;
  coverage: "covered" | "stale" | "ok" | "none";
  days_since_inspection: number | null;
  related_task_id: string | null;
  reason: string;
  suggested_action: string;
}

export interface SchedulingData {
  kpis: SchedulingKpis;
  recommendations: InspectionRecommendation[];
  generated_at: string;
}

// 知识库基础字段（各 category 扩展字段见下方判别联合）
interface KnowledgeItemBase {
  id: string;
  title: string;
  category: string;
  tags: string[];
  description: string;
  status: string;
  reference_count?: number;
  source_file?: string;
}

export interface DeviceItem extends KnowledgeItemBase {
  location?: string;
  model?: string;
  manufacturer?: string;
  install_date?: string;
  last_maintenance?: string | null;
  specs?: { key: string; value: string }[];
  maintenance_log?: { date: string; action: string; result: string }[];
}

export interface RepairItem extends KnowledgeItemBase {
  location?: string;
  repair_date?: string;
  executor?: string;
  type?: string;
  duration?: string;
  timeline?: { stage: string; description: string; time?: string }[];
}

export interface RegulationItem extends KnowledgeItemBase {
  doc_type?: string;
  version?: string;
  publish_date?: string;
  author?: string;
  scope?: string;
  articles?: { number: string; title: string; content: string }[];
}

export interface CaseItem extends KnowledgeItemBase {
  location?: string;
  event_date?: string;
  alarm_level?: string;
  foreign_body?: string;
  size?: string;
  confidence?: number;
  cause?: string;
  process?: string;
  result?: string;
  detection_metrics?: { metric: string; value: string }[];
}

export type KnowledgeItem = DeviceItem | RepairItem | RegulationItem | CaseItem;

export interface KnowledgeNeighbor {
  id: string;
  title: string;
  category: string;
  refs: number;
  weight: number;
}

export interface KnowledgeCitation {
  knowledge_id: string;
  source_type: string;
  source_id: string;
  alarm_id: string | null;
  action?: string;
  confidence?: number;
  decision_source?: string;
  created_at: string;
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

export interface ChatRole {
  key: string;
  name: string;
  description: string;
  icon: string;
}

export interface Conversation {
  id: string;
  role: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface CitedKnowledge {
  text: string;
  score: number;
  source: string;
  category: string;
  title?: string;
  full_category?: string;
}

export interface RelatedAlert {
  alarm_id: string;
  alarm_level: string;
  device_name: string;
  install_position: string;
  foreign_body_type?: string;
  action?: AgentAction;
  confidence?: number;
  created_at?: string;
}

export interface CitedKnowledgeEntry {
  id: string;
  title: string;
  category: string;
  reference_count: number;
}

export interface ToolCallRecord {
  name: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  image_url?: string | null;
  cited_knowledge?: CitedKnowledge[] | null;
  tool_calls?: ToolCallRecord[] | null;
  audio_format?: string | null;
  created_at: string;
}

export type VoiceState = "idle" | "listening" | "thinking" | "speaking";

export interface VoiceChatResponse {
  id?: string;
  content: string;
  audio_base64: string | null;
  audio_format: string | null;
  cited_knowledge?: CitedKnowledge[] | null;
  created_at?: string;
}

export interface QuickVoiceResponse {
  content: string;
  audio_base64: string | null;
  audio_format: string | null;
}

export type DispatchStatus = "OnPatrol" | "Inspecting" | "Waiting" | "Alert" | "Completed";
export type EquipmentStatus = "Loaded" | "Scanning" | "Assigned" | "Pending";
export type StatusFilter = "All" | "Upbound Line" | "Downbound Line" | "Worker" | "Drone" | "Alert";

export interface DispatchDriver {
  name: string;
  code: string;
  avatar_url: string;
  phone: string;
  type: string;
}

export interface DispatchTask {
  id: string;
  truck_id: string;
  subject_type: "Worker" | "Drone";
  line_direction: "Upbound" | "Downbound";
  status: DispatchStatus;
  origin: string;
  destination: string;
  time_left: string;
  distance_km: number;
  driver: DispatchDriver;
  progress_percent: number;
  speed_kmh: number;
  temperature_c: number;
  fuel_percent: number;
  signal_quality: string;
  next_stop: string;
  last_updated: string;
  related_inspection_id: string;
}

export interface SubjectSpecsData {
  subject_id: string;
  unit_type: string;
  payload_kg: number;
  coverage_km: number;
  distance_today_km: number;
  utilization_percent: number;
  documents: Record<string, boolean>;
}

export interface EquipmentItem {
  id: string;
  code: string;
  label: string;
  type: string;
  status: EquipmentStatus;
}

export interface ScheduleEventData {
  id: string;
  subject_id: string;
  title: string;
  start_time: string;
  end_time: string;
  color: string;
  rail_section?: string;
  area?: string;
  assignee_name?: string;
  assignee_type?: string;
  status?: string;
  priority?: string;
}