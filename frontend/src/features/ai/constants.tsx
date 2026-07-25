import { Shield, Wrench, Radio } from "lucide-react";

export const ROLE_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Shield,
  Wrench,
  Radio,
};

export const ROLE_COLORS: Record<string, string> = {
  safety_expert: "#3b82f6",
  maintenance_eng: "#f59e0b",
  dispatch_cmd: "#10b981",
};
