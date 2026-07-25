import { Cpu, Wrench, FileText, History } from "lucide-react";

export const CATEGORIES = [
  { key: "devices", title: "设备档案", code: "DEV", icon: Cpu, count: 0 },
  { key: "repairs", title: "维修记录", code: "RPR", icon: Wrench, count: 0 },
  { key: "regulations", title: "规程文档", code: "REG", icon: FileText, count: 0 },
  { key: "cases", title: "历史案例", code: "CASE", icon: History, count: 0 },
] as const;

export type CategoryKey = "devices" | "repairs" | "regulations" | "cases";

export const CATEGORY_COLORS: Record<string, string> = {
  devices: "#06B6D4",
  repairs: "#10B981",
  regulations: "#F59E0B",
  cases: "#EF4444",
};

export const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  confirm: { label: "建议确认", color: "#10b981" },
  ignore: { label: "建议忽略", color: "#64748b" },
  escalate: { label: "建议升级", color: "#ef4444" },
  approve: { label: "已同意", color: "#10b981" },
  override: { label: "已驳回", color: "#f59e0b" },
  dismiss: { label: "已忽略", color: "#64748b" },
};
