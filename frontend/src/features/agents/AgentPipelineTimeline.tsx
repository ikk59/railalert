import { useEffect, useState } from "react";
import { getAlertDecisions } from "@/services/api";
import type { SubDecision, PipelineProgressEvent, ToolCallRecord, ReasoningStep } from "@/types/railway";
import { AGENT_DEFS, AGENTS_BY_ID } from "./constants";
import { ChevronDown, ChevronRight, CheckCircle, Loader2, Circle, Wrench } from "lucide-react";

interface Props {
  alarmId: string;
  liveProgress?: PipelineProgressEvent[];
}

type AgentStatus = "pending" | "running" | "done" | "none";

export default function AgentPipelineTimeline({ alarmId, liveProgress }: Props) {
  const [subDecisions, setSubDecisions] = useState<SubDecision[] | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAlertDecisions(alarmId)
      .then((records) => {
        if (cancelled) return;
        for (const r of records) {
          if (r.sub_decisions && r.sub_decisions.length > 0) {
            setSubDecisions(r.sub_decisions);
            return;
          }
        }
        setSubDecisions([]);
      })
      .catch(() => {
        if (!cancelled) setSubDecisions([]);
      });
    return () => { cancelled = true; };
  }, [alarmId]);

  const progressMap = new Map<string, PipelineProgressEvent>();
  if (liveProgress) {
    for (const p of liveProgress) {
      progressMap.set(p.agent_id, p);
    }
  }

  const getStatus = (agentId: string): AgentStatus => {
    if (subDecisions && subDecisions.length > 0) {
      const sd = subDecisions.find((s) => s.agent_id === agentId);
      if (sd) return "done";
    }
    if (progressMap.has(agentId)) return "done";
    if (liveProgress && liveProgress.length > 0) {
      const lastDone = liveProgress[liveProgress.length - 1];
      const agentIdx = AGENT_DEFS.findIndex((a) => a.id === agentId);
      const lastIdx = AGENT_DEFS.findIndex((a) => a.id === lastDone.agent_id);
      if (agentIdx === lastIdx + 1) return "running";
    }
    if (subDecisions === null) return "pending";
    return "none";
  };

  const getDuration = (agentId: string): number | null => {
    const prog = progressMap.get(agentId);
    if (prog) return prog.duration_ms;
    const sd = subDecisions?.find((s) => s.agent_id === agentId);
    if (sd) return sd.duration_ms;
    return null;
  };

  const hasAnyData = (subDecisions && subDecisions.length > 0) || (liveProgress && liveProgress.length > 0);
  if (subDecisions !== null && subDecisions.length === 0 && !liveProgress?.length) return null;

  return (
    <div className="mb-2">
      <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-1.5">
        Multi-Agent Pipeline
      </div>
      <div className="flex items-stretch gap-0">
        {AGENT_DEFS.map((agent, i) => {
          const status = getStatus(agent.id);
          const dur = getDuration(agent.id);
          const isExpanded = expanded === agent.id;
          const sd = subDecisions?.find((s) => s.agent_id === agent.id);
          return (
            <div key={agent.id} className="flex items-stretch flex-1 min-w-0">
              <div
                className="flex-1 min-w-0 border border-[#e2e8f0] bg-[#e2e8f0]/60 cursor-pointer hover:bg-[#e2e8f0] transition-colors"
                style={{ borderRadius: 4, borderLeft: i > 0 ? "none" : undefined }}
                onClick={() => sd && setExpanded(isExpanded ? null : agent.id)}
              >
                <div className="flex items-center gap-1 px-1.5 py-1">
                  <span style={{ color: agent.color }}>{agent.icon}</span>
                  <span className="text-[11px] font-mono truncate" style={{ color: agent.color }}>
                    {agent.name.replace("Agent", "")}
                  </span>
                  <span className="ml-auto shrink-0">
                    {status === "done" && <CheckCircle size={10} style={{ color: agent.color }} />}
                    {status === "running" && <Loader2 size={10} className="animate-spin text-[#0066ff]" />}
                    {status === "pending" && <Circle size={10} className="text-[#64748b]" />}
                    {status === "none" && <span className="text-[11px] text-[#64748b]">-</span>}
                  </span>
                </div>
                {dur !== null && (
                  <div className="px-1.5 pb-1 text-[11px] text-[#64748b] font-mono">
                    {dur}ms
                  </div>
                )}
              </div>
              {i < AGENT_DEFS.length - 1 && (
                <div className="flex items-center px-0.5">
                  <ChevronRight size={10} className="text-[#e2e8f0]" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {expanded && (() => {
        const sd = subDecisions?.find((s) => s.agent_id === expanded);
        const agent = AGENTS_BY_ID[expanded];
        if (!sd || !agent) return null;
        return (
          <div
            className="mt-1 border border-[#e2e8f0] bg-[#e2e8f0]/40 p-2"
            style={{ borderRadius: 4, borderLeft: `2px solid ${agent.color}` }}
          >
            <div className="flex items-center gap-1 mb-1">
              <span style={{ color: agent.color }}>{agent.icon}</span>
              <span className="text-[11px] font-semibold" style={{ color: agent.color }}>
                {agent.name}
              </span>
              <ChevronDown size={10} className="ml-auto text-[#64748b]" />
            </div>

            {sd.reasoning_steps && sd.reasoning_steps.length > 0 && (
              <div className="mb-1.5 space-y-1 border-l border-[#e2e8f0] pl-2">
                {sd.reasoning_steps.map((step: ReasoningStep, i: number) => (
                  <div key={i}>
                    <div className="text-[11px] font-semibold text-[#e2e8f0]">{step.title}</div>
                    <div className="text-[11px] text-[#475569] leading-relaxed">{step.content}</div>
                  </div>
                ))}
              </div>
            )}

            {sd.tool_calls && sd.tool_calls.length > 0 && (
              <div className="space-y-0.5 pl-2 border-l border-[#e2e8f0]">
                {sd.tool_calls.map((tc: ToolCallRecord, i: number) => (
                  <div key={i} className="flex items-center gap-1 text-[11px]">
                    <Wrench size={8} className="text-[#64748b] shrink-0" />
                    <span className="text-[#0066ff] font-mono">{tc.name}</span>
                    <span className="text-[#64748b] truncate">
                      ({JSON.stringify(tc.args).slice(0, 40)})
                    </span>
                  </div>
                ))}
              </div>
            )}

            {sd.output && Object.keys(sd.output).length > 0 && (
              <div className="mt-1.5 text-[11px] text-[#475569] leading-relaxed">
                {typeof sd.output.reasoning === "string"
                  ? sd.output.reasoning
                  : typeof sd.output.summary === "string"
                    ? sd.output.summary
                    : JSON.stringify(sd.output).slice(0, 120)}
              </div>
            )}
          </div>
        );
      })()}

      {!hasAnyData && (
        <div className="text-[11px] text-[#64748b] font-mono mt-1">等待Agent处理...</div>
      )}
    </div>
  );
}
