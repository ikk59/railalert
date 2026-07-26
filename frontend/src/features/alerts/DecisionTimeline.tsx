import { useEffect, useState } from "react";
import { getAlertDecisions } from "@/services/api";
import type { AgentDecisionRecord } from "@/types/railway";
import { formatIsoMinute } from "@/utils/format";
import { ACTION_LABELS } from "./constants";
import { AGENT_DEFS } from "@/features/agents/constants";
import { History } from "lucide-react";

export default function DecisionTimeline({ alarmId }: { alarmId: string }) {
  const [decisions, setDecisions] = useState<AgentDecisionRecord[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAlertDecisions(alarmId)
      .then((data) => {
        if (!cancelled) setDecisions(data);
      })
      .catch(() => {
        if (!cancelled) setDecisions([]);
      });
    return () => { cancelled = true; };
  }, [alarmId]);

  if (!decisions || decisions.length === 0) return null;

  return (
    <div className="pt-2 border-t border-[#e2e8f0]">
      <div className="flex items-center gap-1.5 text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">
        <History size={12} />
        Agent 决策分析
      </div>
      <div className="space-y-2 border-l-2 border-[#e2e8f0] pl-3">
        {decisions.map((d) => {
          const actionInfo = ACTION_LABELS[d.action];
          const humanLabel = d.human_action === "approve" ? "已同意" : d.human_action === "override" ? "已驳回" : d.human_action === "dismiss" ? "已忽略" : null;
          const knowledgeCalls = (d.tool_calls ?? []).filter((tc) => tc.name === "search_knowledge");
          return (
            <div key={d.id}>
              <div className="flex items-center gap-2">
                {actionInfo && (
                  <span className="inline-flex items-center gap-1" style={{ color: actionInfo.color }}>
                    {actionInfo.icon}
                    <span className="text-[11px] font-semibold">{actionInfo.label}</span>
                  </span>
                )}
                <span className="text-[11px] text-[#64748b] font-mono">
                  {d.source === "orchestrator" ? "多Agent" : d.source === "ai" ? "AI" : d.source === "rule" ? "规则" : "系统"}
                </span>
                {d.source === "orchestrator" && d.sub_decisions && d.sub_decisions.length > 0 && (
                  <span className="flex items-center gap-0.5">
                    {AGENT_DEFS.map((a) => (
                      <span key={a.id} title={a.name} style={{ color: a.color, lineHeight: 0 }}>
                        {a.icon}
                      </span>
                    ))}
                  </span>
                )}
                <span className="text-[11px] text-[#64748b] font-mono ml-auto">
                  {formatIsoMinute(d.created_at)}
                </span>
              </div>
              <div className="text-[11px] text-[#475569] mt-0.5 leading-relaxed">{d.reasoning}</div>
              {knowledgeCalls.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {knowledgeCalls.flatMap((tc) => {
                    const result = tc.result as { items?: Array<{ source?: string; text?: string }> } | null;
                    return (result?.items ?? []).map((item, idx) => {
                      const kid = item.source ?? "";
                      const title = item.text?.slice(0, 20) ?? kid;
                      return (
                        <a
                          key={`${tc.name}-${idx}`}
                          href={`/knowledge?id=${encodeURIComponent(kid)}`}
                          className="text-[11px] font-mono text-[#0066ff] hover:underline border border-[#e2e8f0] px-1 py-0.5"
                          style={{ borderRadius: 2 }}
                          title={title}
                        >
                          {kid}
                        </a>
                      );
                    });
                  })}
                </div>
              )}
              {humanLabel && (
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="text-[11px] px-1 py-0.5 border border-[#0066ff]/40 text-[#0066ff] font-mono">
                    人工: {humanLabel}
                  </span>
                  {d.human_notes && (
                    <span className="text-[11px] text-[#475569]">{d.human_notes}</span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
