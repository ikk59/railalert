import { ExternalLink } from "lucide-react";
import type { KnowledgeCitationsResponse } from "@/services/api";
import type { KnowledgeCitation } from "@/types/railway";
import { ACTION_LABELS } from "./constants";

interface Props {
  citations: KnowledgeCitationsResponse | null;
}

export default function CitationTimeline({ citations }: Props) {
  if (!citations || citations.total === 0) {
    return <div className="py-8 text-center text-[#64748b] text-xs font-mono">暂无引用记录</div>;
  }

  return (
    <div className="overflow-y-auto flex flex-col min-h-0">
      <div className="font-mono text-[13px] text-[#64748b] mb-2">共 {citations.total} 次引用</div>
      <div className="space-y-2 border-l-2 border-[#e2e8f0] pl-3">
        {citations.citations.map((c: KnowledgeCitation, i: number) => {
          const actionInfo = c.action ? ACTION_LABELS[c.action] : null;
          return (
            <div key={i}>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-mono px-1 py-0.5 border border-[#e2e8f0] text-[#475569]">
                  {c.source_type === "agent_decision" ? "Agent" : "对话"}
                </span>
                {actionInfo && (
                  <span className="text-[13px] font-mono" style={{ color: actionInfo.color }}>
                    {actionInfo.label}
                  </span>
                )}
                <span className="text-[13px] font-mono text-[#64748b] ml-auto">
                  {c.created_at?.slice(5, 16).replace("T", " ")}
                </span>
              </div>
              {c.alarm_id && (
                <a
                  href={`/alerts?alarm_id=${encodeURIComponent(c.alarm_id)}`}
                  className="text-[13px] font-mono text-[#0066ff] hover:underline flex items-center gap-1 mt-0.5"
                >
                  <ExternalLink size={8} />
                  {c.alarm_id}
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
