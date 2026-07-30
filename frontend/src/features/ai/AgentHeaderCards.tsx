import { useState } from "react";
import { Eye, BookOpen, BrainCircuit, TrafficCone, Cpu, Zap, Activity } from "lucide-react";
import { AGENT_DEFS } from "@/features/agents/constants";
import type { AgentMetric, AgentStats } from "@/types/railway";

interface AgentHeaderCardsProps {
  agentStats: AgentStats | null;
  agentMetrics?: AgentMetric[];
  onTriggerQuickPrompt?: (prompt: string) => void;
}

const AGENT_ICONS: Record<string, React.ReactNode> = {
  perception: <Eye size={14} />,
  knowledge: <BookOpen size={14} />,
  risk: <BrainCircuit size={14} />,
  decision: <TrafficCone size={14} />,
};

const CARD_THEMES: Record<
  string,
  {
    border: string;
    hoverBorder: string;
    activeBorder: string;
    btnBg: string;
    modelTag: string;
    accentDot: string;
    accentText: string;
  }
> = {
  perception: {
    border: "border-[#e2e8f0]",
    hoverBorder: "hover:border-[#0066ff]",
    activeBorder: "border-[#0066ff] ring-2 ring-[#0066ff]/20 bg-[#0066ff]/5",
    btnBg: "bg-gradient-to-r from-[#0066ff] to-[#4f46e5]",
    modelTag: "bg-[#0066ff]/8 text-[#0066ff] border-[#0066ff]/20",
    accentDot: "bg-[#0066ff]",
    accentText: "text-[#0066ff]",
  },
  knowledge: {
    border: "border-[#e2e8f0]",
    hoverBorder: "hover:border-[#a78bfa]",
    activeBorder: "border-[#a78bfa] ring-2 ring-[#a78bfa]/20 bg-[#a78bfa]/5",
    btnBg: "bg-gradient-to-r from-[#a78bfa] to-[#7c3aed]",
    modelTag: "bg-[#a78bfa]/8 text-[#7c3aed] border-[#a78bfa]/20",
    accentDot: "bg-[#a78bfa]",
    accentText: "text-[#7c3aed]",
  },
  risk: {
    border: "border-[#e2e8f0]",
    hoverBorder: "hover:border-[#d97706]",
    activeBorder: "border-[#d97706] ring-2 ring-[#d97706]/20 bg-[#d97706]/5",
    btnBg: "bg-gradient-to-r from-[#d97706] to-[#ea580c]",
    modelTag: "bg-[#d97706]/8 text-[#d97706] border-[#d97706]/20",
    accentDot: "bg-[#d97706]",
    accentText: "text-[#d97706]",
  },
  decision: {
    border: "border-[#e2e8f0]",
    hoverBorder: "hover:border-[#059669]",
    activeBorder: "border-[#059669] ring-2 ring-[#059669]/20 bg-[#059669]/5",
    btnBg: "bg-gradient-to-r from-[#059669] to-[#0d9488]",
    modelTag: "bg-[#059669]/8 text-[#059669] border-[#059669]/20",
    accentDot: "bg-[#059669]",
    accentText: "text-[#059669]",
  },
};

const STATUS_STYLES: Record<string, { dot: string; ring: string; label: string }> = {
  active: { dot: "bg-emerald-500", ring: "ring-emerald-200", label: "正常巡航" },
  idle: { dot: "bg-slate-400", ring: "ring-slate-200", label: "空闲" },
  warning: { dot: "bg-amber-500", ring: "ring-amber-200", label: "待处理" },
};

export default function AgentHeaderCards({ agentStats, agentMetrics, onTriggerQuickPrompt }: AgentHeaderCardsProps) {
  const [autoCruise, setAutoCruise] = useState<Record<string, boolean>>({
    perception: true,
    knowledge: true,
    risk: true,
    decision: true,
  });

  const metricsMap = new Map((agentMetrics ?? []).map((m) => [m.id, m]));

  const toggleCruise = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAutoCruise((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="w-full bg-[#f8fafc] border-b border-[#e2e8f0] p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {AGENT_DEFS.map((agent) => {
          const theme = CARD_THEMES[agent.id] || CARD_THEMES.perception;
          const isCruising = autoCruise[agent.id] ?? true;
          const metric = metricsMap.get(agent.id);
          const count = metric?.count ?? agentStats?.by_agent?.[agent.id] ?? 0;
          const status = metric?.status ?? "active";
          const statusStyle = STATUS_STYLES[status] ?? STATUS_STYLES.active;
          const model = metric?.metrics?.model ?? "DashScope qwen-plus";
          const quickLabel = metric?.quick_action_label ?? "快捷指令";
          const quickPrompt = metric?.quick_prompt ?? "";

          return (
            <div
              key={agent.id}
              className={`group relative flex flex-col justify-between rounded-lg border p-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)] transition-all duration-200 ${theme.border} ${theme.hoverBorder} hover:-translate-y-0.5 hover:shadow-md`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border shadow-sm"
                      style={{ borderColor: agent.color + "40", backgroundColor: agent.color + "12", color: agent.color }}
                    >
                      {AGENT_ICONS[agent.id]}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="truncate text-xs font-bold text-[#0f172a] transition-colors group-hover:text-[#0066ff]">
                          {agent.name}
                        </h4>
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ring-2 ${statusStyle.dot} ${statusStyle.ring}`}
                          title={statusStyle.label}
                        />
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-[#64748b]">
                        {metric?.role_title ?? `${agent.id.toUpperCase()} MODULE`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => toggleCruise(agent.id, e)}
                    title={isCruising ? "自动巡航中 (点击切换手动)" : "手动响应中 (点击开启巡航)"}
                    className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium transition-all ${
                      isCruising
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "border-[#e2e8f0] bg-[#f1f5f9] text-[#64748b] hover:bg-[#e2e8f0]"
                    }`}
                  >
                    <Activity className={`h-2.5 w-2.5 ${isCruising ? "animate-pulse text-emerald-600" : ""}`} />
                    <span>{isCruising ? "巡航" : "手动"}</span>
                  </button>
                </div>

                <div className="mt-2.5 flex items-center justify-between">
                  <div className={`flex w-full items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] ${theme.modelTag}`}>
                    <Cpu className="h-3 w-3 shrink-0 text-[#64748b]" />
                    <span className="shrink-0 text-[#64748b]">基座模型:</span>
                    <strong className="truncate font-bold text-[#0f172a]">{model}</strong>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1.5 border-y border-[#f1f5f9] py-1.5 font-mono text-[10px]">
                  <div className="flex items-center justify-between rounded-md border border-[#f1f5f9] bg-[#f8fafc] px-2 py-1">
                    <span className="text-[#64748b]">今日调用:</span>
                    <strong className="text-[#0066ff]">{count} 次</strong>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-[#f1f5f9] bg-[#f8fafc] px-2 py-1">
                    <span className="text-[#64748b]">准确率:</span>
                    <strong className="text-[#0f172a]">
                      {metric?.metrics?.accuracy ?? (agentStats ? `${(agentStats.avg_confidence * 100).toFixed(1)}%` : "--")}
                    </strong>
                  </div>
                </div>

                <p className="mt-2 line-clamp-1 text-[11px] leading-relaxed text-[#475569]">{agent.description}</p>
              </div>

              <div className="mt-3 flex items-center pt-1">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTriggerQuickPrompt?.(quickPrompt);
                  }}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:scale-[1.01] active:scale-95 ${theme.btnBg}`}
                  title={`点击直接发送指令: ${quickLabel}`}
                >
                  <Zap className="h-3.5 w-3.5 text-yellow-300" />
                  <span>{quickLabel}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
