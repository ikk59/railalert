import { LEVEL_COLORS } from "@/types/railway";
import type { RailwayEvent, AlertStatus, ReviewAction, ReasoningStep, ToolCallRecord } from "@/types/railway";
import Field from "@/components/ui/Field";
import DecisionTimeline from "./DecisionTimeline";
import SimilarCases from "./SimilarCases";
import AgentPipelineTimeline from "@/features/agents/AgentPipelineTimeline";
import { useSSE } from "@/hooks/useSSE";
import { ACTION_LABELS, ALARM_STATUS_COLORS } from "./constants";
import { Bot, CheckCircle, XCircle, Eye } from "lucide-react";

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

  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full" style={{ background: c.dot }} />
        <span className="font-mono text-sm font-semibold" style={{ color: c.text }}>
          {e.alarm_level}
        </span>
        <span
          className="ml-auto text-[11px] px-1.5 py-0.5 border"
          style={{ borderColor: `${statusColor}40`, color: statusColor }}
        >
          {e.alarm_status}
        </span>
      </div>

      {e.agent_action && (
        <div className="border border-[#e2e8f0] bg-[#e2e8f0]/50 p-3">
          <div className="flex items-center gap-1.5 mb-2 text-[#0066ff]">
            <Bot size={14} />
            <span className="font-mono text-[11px] uppercase tracking-wider">Agent 分析</span>
            <span className="ml-auto text-[11px] text-[#64748b]">
              {e.agent_source === "orchestrator" ? "多Agent协同" : e.agent_source === "ai" ? "AI 推理" : e.agent_source === "system" ? "系统分析" : "规则引擎"}
            </span>
          </div>
          {agentInfo && (
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1" style={{ color: agentInfo.color }}>
                {agentInfo.icon}
                <span className="text-[11px] font-semibold">{agentInfo.label}</span>
              </span>
              <span className="text-[#64748b]">|</span>
              <span className="text-[11px] text-[#475569]">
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
                  <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-1">推理链</div>
                  <div className="space-y-1.5 border-l-2 border-[#e2e8f0] pl-2">
                    {e.agent_reasoning_steps.map((step: ReasoningStep, i: number) => (
                      <div key={i}>
                        <div className="text-[11px] font-semibold text-[#e2e8f0]">{step.title}</div>
                        <div className="text-[11px] text-[#475569] leading-relaxed">{step.content}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {e.agent_tool_calls && e.agent_tool_calls.length > 0 && (
                <div className="mb-2 space-y-0.5 pl-2 border-l border-[#e2e8f0]">
                  {e.agent_tool_calls.map((tc: ToolCallRecord, i: number) => (
                    <div key={i} className="text-[11px]">
                      <span className="text-[#0066ff] font-mono">{tc.name}</span>
                      <span className="text-[#64748b] ml-1">
                        ({JSON.stringify(tc.args).slice(0, 60)}{JSON.stringify(tc.args).length > 60 ? "..." : ""})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="text-[11px] text-[#475569] leading-relaxed">
            {e.agent_reasoning || "—"}
          </div>
        </div>
      )}

      <div>
        <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">设备信息</div>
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
        <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">异物信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="类型" value={e.foreign_body_type ?? "—"} />
          <Field label="尺寸" value={e.foreign_body_size ?? "—"} />
          <Field label="位置" value={e.foreign_body_position ?? "—"} />
          <Field label="检测事件" value={e.detect_event ?? "—"} />
        </div>
        <div className="mt-2">
          <div className="text-[#64748b] text-[11px] uppercase tracking-wider mb-1">置信度</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-[#e2e8f0] rounded overflow-hidden">
              <div
                className="h-full transition-all"
                style={{ width: `${e.confidence * 100}%`, backgroundColor: c.bar }}
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums" style={{ color: c.text }}>
              {(e.confidence * 100).toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      <div>
        <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">环境数据</div>
        <div className="grid grid-cols-3 gap-x-4 gap-y-2">
          <Field label="温度" value={`${e.env_temperature ?? "—"}℃`} />
          <Field label="湿度" value={e.env_humidity ?? "—"} />
          <Field label="光照" value={e.light_intensity ?? "—"} />
        </div>
      </div>

      <div>
        <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">时间信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="服务器时间" value={e.server_time || "—"} />
          <Field label="时间戳" value={e.timestamp?.toString() ?? "—"} />
        </div>
      </div>

      {needsReview && (
        <div className="flex flex-col gap-2 pt-2 border-t border-[#e2e8f0]">
          <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider">审批操作</div>
          <textarea
            value={notes}
            onChange={(ev) => onNotesChange(ev.target.value)}
            placeholder="备注（可选）..."
            className="w-full px-2 py-1.5 bg-[#e2e8f0] border border-[#e2e8f0] text-[#0f172a] font-mono text-[11px] resize-none focus:outline-none focus:border-[#0066ff]"
            rows={2}
          />
          <div className="flex gap-2">
            <button
              onClick={() => onReview(e.alarm_id, "approve")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#059669]/10 border border-[#059669]/40 text-[#059669] font-mono text-[11px] uppercase tracking-wider hover:bg-[#059669]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              <CheckCircle size={12} />
              {isPending ? "处理中..." : "同意"}
            </button>
            <button
              onClick={() => onReview(e.alarm_id, "override")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#d97706]/10 border border-[#d97706]/40 text-[#d97706] font-mono text-[11px] uppercase tracking-wider hover:bg-[#d97706]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              <XCircle size={12} />
              {isPending ? "处理中..." : "驳回"}
            </button>
            <button
              onClick={() => onReview(e.alarm_id, "dismiss")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#64748b]/10 border border-[#64748b]/40 text-[#64748b] font-mono text-[11px] uppercase tracking-wider hover:bg-[#64748b]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              <Eye size={12} />
              {isPending ? "处理中..." : "忽略"}
            </button>
          </div>
          {error && (
            <div className="text-[11px] text-[#dc2626] font-mono">{error}</div>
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
                className="flex-1 px-3 py-2 bg-[#059669]/10 border border-[#059669]/40 text-[#059669] font-mono text-[11px] uppercase tracking-wider hover:bg-[#059669]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isPending ? "处理中..." : "确认告警"}
              </button>
            ) : (
              <button
                onClick={() => onStatusChange(e.alarm_id, "未确认")}
                disabled={isPending}
                className="flex-1 px-3 py-2 bg-[#d97706]/10 border border-[#d97706]/40 text-[#d97706] font-mono text-[11px] uppercase tracking-wider hover:bg-[#d97706]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isPending ? "处理中..." : "撤销确认"}
              </button>
            )}
          </div>
          {error && (
            <div className="text-[11px] text-[#dc2626] font-mono">{error}</div>
          )}
        </div>
      )}

      {e.notes && (
        <div className="pt-2 border-t border-[#e2e8f0]">
          <div className="text-[#64748b] text-[11px] uppercase tracking-wider mb-1">备注</div>
          <div className="text-[11px] text-[#475569]">{e.notes}</div>
        </div>
      )}

      <DecisionTimeline alarmId={e.alarm_id} />

      <SimilarCases alarmId={e.alarm_id} />
    </div>
  );
}
