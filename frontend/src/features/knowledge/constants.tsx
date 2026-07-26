import { Cpu, Wrench, FileText, History } from "lucide-react";

export const CATEGORIES = [
  { key: "devices", title: "设备档案", code: "DEV", icon: Cpu, count: 0 },
  { key: "repairs", title: "维修记录", code: "RPR", icon: Wrench, count: 0 },
  { key: "regulations", title: "规程文档", code: "REG", icon: FileText, count: 0 },
  { key: "cases", title: "历史案例", code: "CASE", icon: History, count: 0 },
] as const;

export type CategoryKey = "devices" | "repairs" | "regulations" | "cases";

export const CATEGORY_COLORS: Record<string, string> = {
  devices: "#0066ff",
  repairs: "#059669",
  regulations: "#d97706",
  cases: "#dc2626",
};

export const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  confirm: { label: "建议确认", color: "#059669" },
  ignore: { label: "建议忽略", color: "#64748b" },
  escalate: { label: "建议升级", color: "#dc2626" },
  approve: { label: "已同意", color: "#059669" },
  override: { label: "已驳回", color: "#d97706" },
  dismiss: { label: "已忽略", color: "#64748b" },
};
