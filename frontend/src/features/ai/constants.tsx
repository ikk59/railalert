import { Shield, Wrench, Radio } from "lucide-react";

export const ROLE_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Shield,
  Wrench,
  Radio,
};

export const ROLE_COLORS: Record<string, string> = {
  safety_expert: "#3b82f6",
  maintenance_eng: "#d97706",
  dispatch_cmd: "#059669",
};
