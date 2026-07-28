import { useEffect, useState } from "react";
import { LEVEL_COLORS } from "@/types/railway";
import type { RailwayEvent, AlertStatus, ReviewAction, ReasoningStep, ToolCallRecord } from "@/types/railway";
import Field from "@/components/ui/Field";
import DecisionTimeline from "./DecisionTimeline";
import SimilarCases from "./SimilarCases";
import CitedKnowledgeList from "./CitedKnowledgeList";
import AgentPipelineTimeline from "@/features/agents/AgentPipelineTimeline";
import { useSSE } from "@/hooks/useSSE";
import { ACTION_LABELS, ALARM_STATUS_COLORS } from "./constants";
import { Bot, CheckCircle, XCircle, Eye, ChevronDown, ChevronRight, Search, TrendingUp, Wrench, Box, History } from "lucide-react";
import { getAlertDecisions } from "@/services/api";

interface Props {
  event: RailwayEvent;
  isPending: boolean;
  error: string | null;
  notes: string;
  onNotesChange: (notes: string) => void;
  onStatusChange: (alarmId: string, status: AlertStatus) => Promise<void>;
  onReview: (alarmId: string, action: ReviewAction) => Promise<void>;
}

export default function AlertDetail({ event: e, isPending, error, notes, onNotesChange, onStatusChange, onReview }: Props) {
  const c = LEVEL_COLORS[e.alarm_level] || { dot: "#64748B", text: "#64748B", bar: "#64748B" };
  const agentInfo = e.agent_action ? ACTION_LABELS[e.agent_action] : null;
  const needsReview = e.review_status === "pending_review";
  const statusColor = ALARM_STATUS_COLORS[e.alarm_status] ?? "#64748b";
  const { pipelineProgress } = useSSE();

  const [expandedTools, setExpandedTools] = useState<Set<number>>(new Set());
  const [reasoningCollapsed, setReasoningCollapsed] = useState(false);
  const [decisionExpanded, setDecisionExpanded] = useState(false);
  const [decisionCount, setDecisionCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getAlertDecisions(e.alarm_id)
      .then(data => { if (!cancelled) setDecisionCount(data.length); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [e.alarm_id]);

  const toggleTool = (index: number) => {
    setExpandedTools(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const formatToolResult = (name: string, result: unknown): string => {
    if (!result) return "结果不可用";
    try {
      switch (name) {
        case "search_knowledge": {
          const r = result as Record<string, unknown>;
          const items = (r?.items ?? []) as Array<Record<string, unknown>>;
          if (items.length === 0) return "未找到相关知识";
          const first = ((items[0]?.text as string) ?? "").slice(0, 50);
          return `找到 ${items.length} 条相关知识 — "${first}${first.length >= 50 ? "..." : ""}"`;
        }
        case "get_trend_data": {
          const r = result as Record<string, unknown>;
          const data = r?.data;
          if (!data) return JSON.stringify(result).slice(0, 100);
          const entries = Array.isArray(data) ? data : [];
          const total = entries.reduce((s: number, d) => s + ((d as Record<string, number>).total ?? 0), 0);
          return `7天告警总数 ${total}`;
        }
        case "get_device_status": {
          const r = result as Record<string, unknown>;
          const status = (r?.device_status as string) ?? "未知";
          const count = (r?.alert_count as number) ?? (r?.total_alerts as number) ?? 0;
          return `设备状态: ${status}, 告警次数: ${count}`;
        }
        default:
          return JSON.stringify(result).slice(0, 100);
      }
    } catch {
      return "结果解析异常";
    }
  };

  const getToolIcon = (name: string) => {
    const iconMap: Record<string, React.ComponentType<{ size?: number }>> = {
      search_knowledge: Search,
      get_trend_data: TrendingUp,
      get_device_status: Wrench,
    };
    const Icon = iconMap[name] || Box;
    return <Icon size={12} />;
  };

  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full" style={{ background: c.dot }} />
        <span className="font-mono text-sm font-semibold" style={{ color: c.text }}>
          {e.alarm_level}
        </span>
        <span
          className="ml-auto text-[13px] px-1.5 py-0.5 border"
          style={{ borderColor: `${statusColor}40`, color: statusColor }}
        >
          {e.alarm_status}
        </span>
      </div>

      {e.agent_action && (
        <div className="border border-[#e2e8f0] bg-[#e2e8f0]/50 p-3">
          <div className="flex items-center gap-1.5 mb-2 text-[#0066ff]">
            <Bot size={14} />
            <span className="font-mono text-[13px] uppercase tracking-wider">Agent 分析</span>
            <span className="ml-auto text-[13px] text-[#64748b]">
              {e.agent_source === "orchestrator" ? "多Agent协同" : e.agent_source === "ai" ? "AI 推理" : e.agent_source === "system" ? "系统分析" : "规则引擎"}
            </span>
          </div>
          {agentInfo && (
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1" style={{ color: agentInfo.color }}>
                {agentInfo.icon}
                <span className="text-[13px] font-semibold">{agentInfo.label}</span>
              </span>
              <span className="text-[#64748b]">|</span>
              <span className="text-[13px] text-[#475569]">
                置信度 {(e.agent_confidence! * 100).toFixed(0)}%
              </span>
            </div>
          )}

          {e.agent_source === "orchestrator" || pipelineProgress[e.alarm_id]?.length ? (
            <AgentPipelineTimeline
              alarmId={e.alarm_id}
              liveProgress={pipelineProgress[e.alarm_id]}
            />
          ) : (
            <>
              {e.agent_reasoning_steps && e.agent_reasoning_steps.length > 0 && (
                <div className="mb-2">
                  <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-1">推理链</div>
                  <div className="space-y-1.5 border-l-2 border-[#e2e8f0] pl-2">
                    {e.agent_reasoning_steps.map((step: ReasoningStep, i: number) => (
                      <div key={i}>
                        <div className="text-[13px] font-semibold text-[#e2e8f0]">{step.title}</div>
                        <div className="text-[13px] text-[#475569] leading-relaxed">{step.content}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {e.agent_tool_calls && e.agent_tool_calls.length > 0 && (
                <div className="mb-2">
                  <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-1">工具链</div>
                  <div className="space-y-1">
                    {e.agent_tool_calls.map((tc: ToolCallRecord, i: number) => {
                      const isExpanded = expandedTools.has(i);
                      return (
                        <div key={i} className="border border-[#e2e8f0] bg-[#e2e8f0]/30" style={{ borderRadius: 4 }}>
                          <div
                            className="flex items-center gap-1.5 px-2 py-1 cursor-pointer hover:bg-[#e2e8f0]/50 transition-colors"
                            onClick={() => toggleTool(i)}
                          >
                            <span className="text-[#64748b] shrink-0">{getToolIcon(tc.name)}</span>
                            <span className="text-[#0066ff] font-mono text-[13px]">{tc.name}</span>
                            <span className="text-[#64748b] text-[13px] truncate">
                              ({JSON.stringify(tc.args).slice(0, 40)})
                            </span>
                            {isExpanded
                              ? <ChevronDown size={10} className="ml-auto text-[#64748b] shrink-0" />
                              : <ChevronRight size={10} className="ml-auto text-[#64748b] shrink-0" />
                            }
                          </div>
                          {isExpanded && (
                            <div className="px-2 pb-1.5 border-t border-[#e2e8f0] pt-1">
                              <div className="text-[13px] text-[#475569] leading-relaxed font-mono">
                                {formatToolResult(tc.name, tc.result)}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {e.agent_reasoning ? (
            !reasoningCollapsed ? (
              <div className="text-[13px] text-[#475569] leading-relaxed">
                {e.agent_reasoning}
                {e.agent_reasoning.length > 80 && (
                  <button
                    onClick={() => setReasoningCollapsed(true)}
                    className="text-[#0066ff] ml-1 text-[12px] hover:underline font-mono"
                  >
                    收起
                  </button>
                )}
              </div>
            ) : (
              <div className="text-[13px] text-[#475569] leading-relaxed">
                {e.agent_reasoning.slice(0, 80)}...
                <button
                  onClick={() => setReasoningCollapsed(false)}
                  className="text-[#0066ff] ml-1 text-[12px] hover:underline font-mono"
                >
                  展开
                </button>
              </div>
            )
          ) : (
            <div className="text-[13px] text-[#475569]">—</div>
          )}
        </div>
      )}

      <div>
        <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">设备信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="设备名称" value={e.device_name ?? "—"} />
          <Field label="设备 ID" value={e.device_id ?? "—"} />
          <Field label="安装位置" value={e.install_position ?? "—"} />
          <Field label="线路区段" value={e.rail_section ?? "—"} />
          <Field label="设备状态" value={e.device_status ?? "—"} />
          <Field label="算法版本" value={e.algorithm_version ?? "—"} />
        </div>
      </div>

      <div>
        <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">异物信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="类型" value={e.foreign_body_type ?? "—"} />
          <Field label="尺寸" value={e.foreign_body_size ?? "—"} />
          <Field label="位置" value={e.foreign_body_position ?? "—"} />
          <Field label="检测事件" value={e.detect_event ?? "—"} />
        </div>
        <div className="mt-2">
          <div className="text-[#64748b] text-[13px] uppercase tracking-wider mb-1">置信度</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-[#e2e8f0] rounded overflow-hidden">
              <div
                className="h-full transition-all"
                style={{ width: `${e.confidence * 100}%`, backgroundColor: c.bar }}
              />
            </div>
            <span className="font-mono text-[13px] tabular-nums" style={{ color: c.text }}>
              {(e.confidence * 100).toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      <div>
        <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">环境数据</div>
        <div className="grid grid-cols-3 gap-x-4 gap-y-2">
          <Field label="温度" value={`${e.env_temperature ?? "—"}℃`} />
          <Field label="湿度" value={e.env_humidity ?? "—"} />
          <Field label="光照" value={e.light_intensity ?? "—"} />
        </div>
      </div>

      <div>
        <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">时间信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="服务器时间" value={e.server_time || "—"} />
          <Field label="时间戳" value={e.timestamp?.toString() ?? "—"} />
        </div>
      </div>

      {needsReview && (
        <div className="flex flex-col gap-2 pt-2 border-t border-[#e2e8f0]">
          <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider">审批操作</div>
          <textarea
            value={notes}
            onChange={(ev) => onNotesChange(ev.target.value)}
            placeholder="备注（可选）..."
            className="w-full px-2 py-1.5 bg-[#e2e8f0] border border-[#e2e8f0] text-[#0f172a] font-mono text-[13px] resize-none focus:outline-none focus:border-[#0066ff]"
            rows={2}
          />
          <div className="flex gap-2">
            <button
              onClick={() => onReview(e.alarm_id, "approve")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#059669]/10 border border-[#059669]/40 text-[#059669] font-mono text-[13px] uppercase tracking-wider hover:bg-[#059669]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              <CheckCircle size={12} />
              {isPending ? "处理中..." : "同意"}
            </button>
            <button
              onClick={() => onReview(e.alarm_id, "override")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#d97706]/10 border border-[#d97706]/40 text-[#d97706] font-mono text-[13px] uppercase tracking-wider hover:bg-[#d97706]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              <XCircle size={12} />
              {isPending ? "处理中..." : "驳回"}
            </button>
            <button
              onClick={() => onReview(e.alarm_id, "dismiss")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#64748b]/10 border border-[#64748b]/40 text-[#64748b] font-mono text-[13px] uppercase tracking-wider hover:bg-[#64748b]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              <Eye size={12} />
              {isPending ? "处理中..." : "忽略"}
            </button>
          </div>
          {error && (
            <div className="text-[13px] text-[#dc2626] font-mono">{error}</div>
          )}
        </div>
      )}

      {!needsReview && (
        <div className="flex flex-col gap-2 pt-2 border-t border-[#e2e8f0]">
          <div className="flex gap-2">
            {e.alarm_status === "未确认" ? (
              <button
                onClick={() => onStatusChange(e.alarm_id, "已确认")}
                disabled={isPending}
                className="flex-1 px-3 py-2 bg-[#059669]/10 border border-[#059669]/40 text-[#059669] font-mono text-[13px] uppercase tracking-wider hover:bg-[#059669]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isPending ? "处理中..." : "确认告警"}
              </button>
            ) : (
              <button
                onClick={() => onStatusChange(e.alarm_id, "未确认")}
                disabled={isPending}
                className="flex-1 px-3 py-2 bg-[#d97706]/10 border border-[#d97706]/40 text-[#d97706] font-mono text-[13px] uppercase tracking-wider hover:bg-[#d97706]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isPending ? "处理中..." : "撤销确认"}
              </button>
            )}
          </div>
          {error && (
            <div className="text-[13px] text-[#dc2626] font-mono">{error}</div>
          )}
        </div>
      )}

      {e.notes && (
        <div className="pt-2 border-t border-[#e2e8f0]">
          <div className="text-[#64748b] text-[13px] uppercase tracking-wider mb-1">备注</div>
          <div className="text-[13px] text-[#475569]">{e.notes}</div>
        </div>
      )}

      {decisionCount > 0 && (
        <div className="pt-2 border-t border-[#e2e8f0]">
          <div
            className="flex items-center gap-1.5 text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2 cursor-pointer select-none hover:opacity-80"
            onClick={() => setDecisionExpanded(!decisionExpanded)}
          >
            <History size={12} />
            Agent 决策分析
            <span className="text-[#64748b] normal-case tracking-normal">（{decisionCount} 条记录）</span>
            {decisionExpanded
              ? <ChevronDown size={12} className="ml-auto text-[#64748b]" />
              : <ChevronRight size={12} className="ml-auto text-[#64748b]" />
            }
          </div>
          {decisionExpanded && <DecisionTimeline alarmId={e.alarm_id} />}
        </div>
      )}

      <CitedKnowledgeList alarmId={e.alarm_id} />

      <SimilarCases alarmId={e.alarm_id} />
    </div>
  );
}
