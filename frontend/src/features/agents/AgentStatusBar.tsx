import type { AgentStats } from "@/types/railway";
import { AGENT_DEFS } from "./constants";
import { Bot, Clock, CheckCircle, XCircle, Eye } from "lucide-react";

export default function AgentStatusBar({ stats }: { stats: AgentStats | null }) {
  if (!stats) return null;
  const pipelineCount = stats.by_agent?.["orchestrator"] ?? 0;
  return (
    <div className="flex items-center gap-4 px-4 py-2 mb-3 border border-[#2e4470] bg-[#1c2d4a] font-mono text-[11px] overflow-x-auto">
      <div className="flex items-center gap-1.5 text-[#06b6d4] shrink-0">
        <Bot size={14} />
        <span className="uppercase tracking-wider">Agent</span>
      </div>
      <span className="text-[#64748b]">|</span>
      <span className="text-[#9ca3af] shrink-0">
        今日分析 <span className="text-[#e5e7eb] font-semibold">{stats.today_total}</span>
      </span>
      <span className="text-[#64748b]">|</span>
      <span className="flex items-center gap-1 text-[#06b6d4] shrink-0">
        <Clock size={12} />
        待审批 <span className="font-semibold">{stats.pending_review}</span>
      </span>
      <span className="text-[#64748b]">|</span>
      <span className="flex items-center gap-1 text-[#10b981] shrink-0">
        <CheckCircle size={11} />
        <span>{stats.approved}</span>
      </span>
      <span className="flex items-center gap-1 text-[#f59e0b] shrink-0">
        <XCircle size={11} />
        <span>{stats.overridden}</span>
      </span>
      <span className="flex items-center gap-1 text-[#64748b] shrink-0">
        <Eye size={11} />
        <span>{stats.dismissed}</span>
      </span>
      <span className="text-[#64748b]">|</span>
      <span className="text-[#9ca3af] shrink-0">
        规则 <span className="text-[#e5e7eb]">{stats.rule_count}</span> / AI <span className="text-[#e5e7eb]">{stats.ai_count}</span>
      </span>
      <span className="text-[#64748b]">|</span>
      <span className="text-[#9ca3af] shrink-0">
        平均置信度 <span className="text-[#e5e7eb]">{(stats.avg_confidence * 100).toFixed(0)}%</span>
      </span>
      {pipelineCount > 0 && (
        <>
          <span className="text-[#64748b]">|</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[9px] text-[#64748b] uppercase">Pipeline</span>
            {AGENT_DEFS.map((a) => (
              <span
                key={a.id}
                className="flex items-center gap-0.5"
                title={`${a.name}: ${pipelineCount} 次`}
              >
                <span style={{ color: a.color }}>{a.icon}</span>
                <span className="text-[9px]" style={{ color: a.color }}>{pipelineCount}</span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}