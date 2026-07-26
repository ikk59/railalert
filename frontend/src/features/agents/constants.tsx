import { Eye, BookOpen, BrainCircuit, TrafficCone } from "lucide-react";

export interface AgentDef {
  id: string;
  name: string;
  color: string;
  icon: React.ReactNode;
  description: string;
}

export const AGENT_DEFS: AgentDef[] = [
  {
    id: "perception",
    name: "感知Agent",
    color: "#0066ff",
    icon: <Eye size={14} />,
    description: "数据校验、置信度评分、环境异常检测",
  },
  {
    id: "knowledge",
    name: "知识Agent",
    color: "#a78bfa",
    icon: <BookOpen size={14} />,
    description: "RAG检索规范、案例匹配、设备档案查询",
  },
  {
    id: "risk",
    name: "风险Agent",
    color: "#d97706",
    icon: <BrainCircuit size={14} />,
    description: "多维度风险评估、趋势分析、影响范围判定",
  },
  {
    id: "decision",
    name: "决策Agent",
    color: "#059669",
    icon: <TrafficCone size={14} />,
    description: "处置方案生成、巡检调度建议",
  },
];

export const AGENTS_BY_ID: Record<string, AgentDef> = Object.fromEntries(
  AGENT_DEFS.map((a) => [a.id, a])
);
