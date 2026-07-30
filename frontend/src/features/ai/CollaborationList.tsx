import { useState } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import type { RailwayEvent } from "@/types/railway";

interface CollaborationListProps {
  events: RailwayEvent[];
  onAnalyzeEvent: (event: RailwayEvent) => void;
}

const LEVEL_MAP: Record<string, { label: string; bg: string; text: string; border: string }> = {
  紧急告警: { label: "高风险", bg: "bg-rose-100", text: "text-rose-700", border: "border-rose-200" },
  重要告警: { label: "中风险", bg: "bg-amber-100", text: "text-amber-700", border: "border-amber-200" },
  一般告警: { label: "低风险", bg: "bg-blue-100", text: "text-blue-700", border: "border-blue-200" },
};

const STATUS_LABELS: Record<string, string> = {
  未确认: "待处理",
  已确认: "处理中",
  已驳回: "已驳回",
  已忽略: "已归档",
};

function formatTime(ts: number): string {
  const d = new Date(ts * 1000);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function CollaborationList({ events, onAnalyzeEvent }: CollaborationListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedId(expandedId === id ? null : id);
  };

  if (events.length === 0) return null;

  return (
    <div className="w-full border-b border-[#e2e8f0] bg-[#f8fafc]">
      <button
        onClick={() => setDrawerOpen(!drawerOpen)}
        className="flex w-full items-center justify-between border-b border-[#e2e8f0] bg-[#f1f5f9]/60 px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#e2e8f0]/60 transition-colors"
      >
        <span className="flex items-center gap-1.5">
          {drawerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          最近协作记录
        </span>
        <span className="font-mono text-[10px] text-[#64748b]">{events.length} 条</span>
      </button>

      {drawerOpen && (
        <div className="divide-y divide-[#e2e8f0] bg-white font-mono text-xs">
          {events.slice(0, 10).map((evt) => {
            const level = LEVEL_MAP[evt.alarm_level] || LEVEL_MAP["一般告警"];
            const isExpanded = expandedId === evt.alarm_id;

            return (
              <div
                key={evt.alarm_id}
                className={`transition-colors ${isExpanded ? "bg-[#0066ff]/5" : "hover:bg-[#f8fafc]"}`}
              >
                <div
                  onClick={(e) => toggleExpand(evt.alarm_id, e)}
                  className="flex cursor-pointer select-none items-center justify-between px-4 py-2"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-[#0f172a]">{evt.alarm_id}</span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${level.bg} ${level.text} ${level.border}`}
                    >
                      {level.label}
                    </span>
                    <span className="font-sans text-xs text-[#0f172a]">
                      {evt.foreign_body_type || evt.detect_event}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[10px] tracking-wider text-[#64748b]">
                    <span>{STATUS_LABELS[evt.alarm_status] || evt.alarm_status}</span>
                    <span>{formatTime(evt.timestamp)}</span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#f1f5f9] bg-[#f8fafc] px-4 pb-3 pt-2 font-sans text-xs text-[#475569]">
                    <div className="flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
                      <div className="space-y-1">
                        <p className="font-medium text-[#0f172a]">{evt.agent_reasoning || evt.detect_event}</p>
                        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[#64748b]">
                          <span>
                            位置:{" "}
                            <strong className="text-[#0f172a]">
                              {evt.install_position} · {evt.rail_section}
                            </strong>
                          </span>
                          <span>
                            温度: <strong className="text-[#d97706]">{evt.env_temperature}°C</strong>
                          </span>
                          <span>
                            置信度: <strong className="text-[#0066ff]">{(evt.confidence * 100).toFixed(1)}%</strong>
                          </span>
                          <span>
                            设备: <strong className="text-[#0f172a]">{evt.device_name}</strong>
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => onAnalyzeEvent(evt)}
                        className="flex shrink-0 items-center gap-1 rounded bg-[#0066ff] px-3 py-1 text-xs font-medium text-white shadow-xs transition-all hover:bg-[#0052cc]"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        发起协同分析
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
