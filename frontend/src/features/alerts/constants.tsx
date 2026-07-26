import type { ReviewStatus } from "@/types/railway";
import { CheckCircle, XCircle, AlertTriangle } from "lucide-react";

export const ACTION_LABELS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  confirm: { label: "建议确认", color: "#059669", icon: <CheckCircle size={12} /> },
  ignore: { label: "建议忽略", color: "#64748b", icon: <XCircle size={12} /> },
  escalate: { label: "建议升级", color: "#dc2626", icon: <AlertTriangle size={12} /> },
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, { label: string; color: string }> = {
  pending_review: { label: "待审批", color: "#0066ff" },
  approved: { label: "已同意", color: "#059669" },
  overridden: { label: "已驳回", color: "#d97706" },
  dismissed: { label: "已忽略", color: "#64748b" },
};

/** 告警状态徽章配色（未确认红 / 已确认绿 / 已驳回黄 / 已忽略灰） */
export const ALARM_STATUS_COLORS: Record<string, string> = {
  未确认: "#dc2626",
  已确认: "#059669",
  已驳回: "#d97706",
  已忽略: "#64748b",
};
