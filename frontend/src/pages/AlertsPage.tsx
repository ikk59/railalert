import { useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import { LEVEL_COLORS, LEVEL_LABEL } from "@/types/railway";
import { useEvents } from "@/hooks/useEvents";
import { updateAlertStatus, reviewAlert, getAgentStats, getSimilarCases, getAlertDecisions } from "@/services/api";
import type { RailwayEvent, AlertStatus, ReviewAction, ReviewStatus, AgentStats, ToolCallRecord, ReasoningStep, AgentDecisionRecord } from "@/types/railway";
import type { SimilarCase } from "@/services/api";
import { Bot, CheckCircle, XCircle, AlertTriangle, Eye, Clock, ChevronDown, Wrench, BookOpen, History } from "lucide-react";

const LEVEL_FILTERS = [
  { key: "all", label: "全部" },
  { key: "紧急告警", label: "紧急" },
  { key: "重要告警", label: "重要" },
  { key: "一般告警", label: "一般" },
];

const REVIEW_FILTERS: { key: string; label: string; icon: React.ReactNode }[] = [
  { key: "all", label: "全部", icon: null },
  { key: "pending_review", label: "待审批", icon: <Clock size={10} /> },
  { key: "approved", label: "已同意", icon: <CheckCircle size={10} /> },
  { key: "overridden", label: "已驳回", icon: <XCircle size={10} /> },
  { key: "dismissed", label: "已忽略", icon: <Eye size={10} /> },
];

const ACTION_LABELS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  confirm: { label: "建议确认", color: "#10b981", icon: <CheckCircle size={12} /> },
  ignore: { label: "建议忽略", color: "#64748b", icon: <XCircle size={12} /> },
  escalate: { label: "建议升级", color: "#ef4444", icon: <AlertTriangle size={12} /> },
};

const REVIEW_STATUS_LABELS: Record<ReviewStatus, { label: string; color: string }> = {
  pending_review: { label: "待审批", color: "#06b6d4" },
  approved: { label: "已同意", color: "#10b981" },
  overridden: { label: "已驳回", color: "#f59e0b" },
  dismissed: { label: "已忽略", color: "#64748b" },
};

function formatDateTime(serverTime: string) {
  return serverTime || "—";
}

function formatTime(ts: number) {
  return new Date(ts * 1000).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[#64748b] text-[10px] uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-mono text-[11px] text-[#e5e7eb]">{value || "—"}</div>
    </div>
  );
}

function AgentStatusBar({ stats }: { stats: AgentStats | null }) {
  if (!stats) return null;
  return (
    <div className="flex items-center gap-4 px-4 py-2 mb-3 border border-[#2e4470] bg-[#1c2d4a] font-mono text-[11px]">
      <div className="flex items-center gap-1.5 text-[#06b6d4]">
        <Bot size={14} />
        <span className="uppercase tracking-wider">Agent</span>
      </div>
      <span className="text-[#64748b]">|</span>
      <span className="text-[#9ca3af]">
        今日分析 <span className="text-[#e5e7eb] font-semibold">{stats.today_total}</span>
      </span>
      <span className="text-[#64748b]">|</span>
      <span className="text-[#9ca3af]">
        待审批 <span className="text-[#06b6d4] font-semibold">{stats.pending_review}</span>
      </span>
      <span className="text-[#64748b]">|</span>
      <span className="text-[#9ca3af]">
        规则 <span className="text-[#e5e7eb]">{stats.rule_count}</span> / AI <span className="text-[#e5e7eb]">{stats.ai_count}</span>
      </span>
      <span className="text-[#64748b]">|</span>
      <span className="text-[#9ca3af]">
        平均置信度 <span className="text-[#e5e7eb]">{(stats.avg_confidence * 100).toFixed(0)}%</span>
      </span>
    </div>
  );
}

export default function AlertsPage() {
  const { events, setEvents, isLoading } = useEvents();
  const [levelFilter, setLevelFilter] = useState("all");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [agentStats, setAgentStats] = useState<AgentStats | null>(null);

  useEffect(() => {
    getAgentStats().then(setAgentStats).catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (levelFilter !== "all" && e.alarm_level !== levelFilter) return false;
      if (reviewFilter !== "all" && e.review_status !== reviewFilter) return false;
      return true;
    });
  }, [events, levelFilter, reviewFilter]);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return events.find((e) => e.alarm_id === selectedId) || null;
  }, [events, selectedId]);

  const pendingCount = events.filter((e) => e.review_status === "pending_review").length;
  const openCount = events.filter((e) => e.alarm_status === "未确认").length;

  const handleStatusChange = async (alarmId: string, status: AlertStatus) => {
    setPendingId(alarmId);
    setActionError(null);
    try {
      const updated = await updateAlertStatus(alarmId, status);
      setEvents((prev) => prev.map((e) => (e.alarm_id === alarmId ? updated : e)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "MOCK_MODE_NO_BACKEND") {
        setEvents((prev) =>
          prev.map((e) => (e.alarm_id === alarmId ? { ...e, alarm_status: status } : e))
        );
      } else {
        setActionError(msg);
      }
    } finally {
      setPendingId(null);
    }
  };

  const handleReview = async (alarmId: string, action: ReviewAction) => {
    setPendingId(alarmId);
    setActionError(null);
    try {
      await reviewAlert(alarmId, action, reviewNotes || undefined);
      setEvents((prev) =>
        prev.map((e) => {
          if (e.alarm_id !== alarmId) return e;
          const statusMap: Record<ReviewAction, string> = {
            approve: "已确认",
            override: "已确认",
            dismiss: "已忽略",
          };
          const reviewMap: Record<ReviewAction, ReviewStatus> = {
            approve: "approved",
            override: "overridden",
            dismiss: "dismissed",
          };
          return {
            ...e,
            alarm_status: statusMap[action],
            review_status: reviewMap[action],
            decided_by: "human" as const,
            notes: reviewNotes || undefined,
            resolved_at: new Date().toISOString(),
          };
        })
      );
      setReviewNotes("");
      getAgentStats().then(setAgentStats).catch(() => {});
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "MOCK_MODE_NO_BACKEND") {
        setEvents((prev) =>
          prev.map((e) => {
            if (e.alarm_id !== alarmId) return e;
            const reviewMap: Record<ReviewAction, ReviewStatus> = {
              approve: "approved",
              override: "overridden",
              dismiss: "dismissed",
            };
            return { ...e, review_status: reviewMap[action], decided_by: "human" as const };
          })
        );
        setReviewNotes("");
      } else {
        setActionError(msg);
      }
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        code="02 · ALERTS"
        title="告警管理"
        count={`${events.length} EVENTS · ${openCount} OPEN · ${pendingCount} PENDING`}
      />

      <AgentStatusBar stats={agentStats} />

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {LEVEL_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setLevelFilter(f.key)}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
              levelFilter === f.key
                ? "bg-[#06b6d4]/15 border-[#06b6d4] text-[#06b6d4]"
                : "border-[#2e4470] text-[#9ca3af] hover:border-[#4a6590] hover:text-[#e5e7eb]"
            }`}
          >
            {f.label}
          </button>
        ))}
        <span className="w-px h-5 bg-[#2e4470] mx-1" />
        {REVIEW_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setReviewFilter(f.key)}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider border transition-colors flex items-center gap-1 ${
              reviewFilter === f.key
                ? "bg-[#06b6d4]/15 border-[#06b6d4] text-[#06b6d4]"
                : "border-[#2e4470] text-[#9ca3af] hover:border-[#4a6590] hover:text-[#e5e7eb]"
            }`}
          >
            {f.icon}
            {f.label}
            {f.key === "pending_review" && pendingCount > 0 && (
              <span className="ml-1 px-1 py-0 text-[9px] bg-[#06b6d4]/20 text-[#06b6d4] rounded">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
        <span className="ml-auto font-mono text-[10px] text-[#64748b]">
          {filtered.length} / {events.length}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Panel
          title="告警列表"
          code="EVENT · DESC"
          className="col-span-2"
          right={<span>{isLoading ? "加载中..." : "时间倒序"}</span>}
        >
          <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 320px)" }}>
            <table className="w-full font-mono text-xs">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-[#64748b] border-b border-[#2e4470] sticky top-0 bg-[#1c2d4a]">
                  <th className="py-2 font-normal">时间</th>
                  <th className="py-2 font-normal">位置</th>
                  <th className="py-2 font-normal">等级</th>
                  <th className="py-2 font-normal">Agent 建议</th>
                  <th className="py-2 font-normal">置信度</th>
                  <th className="py-2 font-normal">审批状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2e4470]/60">
                {filtered.map((e) => {
                  const c = LEVEL_COLORS[e.alarm_level] || { dot: "#64748B", text: "#64748B" };
                  const isSelected = selectedId === e.alarm_id;
                  const agentInfo = e.agent_action ? ACTION_LABELS[e.agent_action] : null;
                  const reviewInfo = e.review_status ? REVIEW_STATUS_LABELS[e.review_status as ReviewStatus] : null;
                  return (
                    <tr
                      key={e.alarm_id}
                      onClick={() => setSelectedId(e.alarm_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#06b6d4]/10"
                          : e.review_status === "pending_review"
                          ? "hover:bg-[#06b6d4]/[0.03] border-l-2 border-l-[#06b6d4]/40"
                          : "hover:bg-white/[0.02]"
                      }`}
                    >
                      <td className="py-2 text-[#9ca3af] tabular-nums">{formatTime(e.timestamp)}</td>
                      <td className="py-2 text-[#e5e7eb]">{e.install_position}</td>
                      <td className="py-2">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full" style={{ background: c.dot }} />
                          <span style={{ color: c.text }}>{LEVEL_LABEL[e.alarm_level] || e.alarm_level}</span>
                        </span>
                      </td>
                      <td className="py-2">
                        {agentInfo ? (
                          <span className="inline-flex items-center gap-1" style={{ color: agentInfo.color }}>
                            {agentInfo.icon}
                            <span className="text-[10px]">{agentInfo.label}</span>
                          </span>
                        ) : (
                          <span className="text-[#64748b] text-[10px]">—</span>
                        )}
                      </td>
                      <td className="py-2">
                        <div className="flex items-center gap-1.5">
                          <div className="w-12 h-1 bg-[#152238] rounded overflow-hidden">
                            <div
                              className="h-full rounded"
                              style={{
                                width: `${(e.agent_confidence ?? e.confidence) * 100}%`,
                                backgroundColor: (e.agent_confidence ?? e.confidence) > 0.7 ? "#10b981" : (e.agent_confidence ?? e.confidence) > 0.4 ? "#f59e0b" : "#ef4444",
                              }}
                            />
                          </div>
                          <span className="text-[10px] tabular-nums text-[#9ca3af]">
                            {((e.agent_confidence ?? e.confidence) * 100).toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2">
                        {reviewInfo ? (
                          <span
                            className="text-[10px] px-1.5 py-0.5 border"
                            style={{ borderColor: `${reviewInfo.color}40`, color: reviewInfo.color }}
                          >
                            {reviewInfo.label}
                          </span>
                        ) : (
                          <span className="text-[#64748b] text-[10px]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#64748b] text-xs">
                      无匹配告警
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="告警详情"
          code={selected ? selected.alarm_id : "—"}
          className="self-start"
        >
          {selected ? (
            <DetailContent
              event={selected}
              isPending={pendingId === selected.alarm_id}
              error={actionError}
              notes={reviewNotes}
              onNotesChange={setReviewNotes}
              onStatusChange={handleStatusChange}
              onReview={handleReview}
            />
          ) : (
            <div className="py-12 text-center text-[#64748b] text-xs font-mono">
              选择一条告警查看详情
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

interface DetailContentProps {
  event: RailwayEvent;
  isPending: boolean;
  error: string | null;
  notes: string;
  onNotesChange: (notes: string) => void;
  onStatusChange: (alarmId: string, status: AlertStatus) => Promise<void>;
  onReview: (alarmId: string, action: ReviewAction) => Promise<void>;
}

function DetailContent({ event: e, isPending, error, notes, onNotesChange, onStatusChange, onReview }: DetailContentProps) {
  const c = LEVEL_COLORS[e.alarm_level] || { dot: "#64748B", text: "#64748B", bar: "#64748B" };
  const agentInfo = e.agent_action ? ACTION_LABELS[e.agent_action] : null;
  const needsReview = e.review_status === "pending_review";

  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full" style={{ background: c.dot }} />
        <span className="font-mono text-sm font-semibold" style={{ color: c.text }}>
          {e.alarm_level}
        </span>
        <span className={`ml-auto text-[10px] px-1.5 py-0.5 border ${
          e.alarm_status === "未确认"
            ? "border-[#ef4444]/40 text-[#ef4444]"
            : "border-[#10b981]/40 text-[#10b981]"
        }`}>
          {e.alarm_status}
        </span>
      </div>

      {e.agent_action && (
        <div className="border border-[#2e4470] bg-[#152238]/50 p-3">
          <div className="flex items-center gap-1.5 mb-2 text-[#06b6d4]">
            <Bot size={14} />
            <span className="font-mono text-[10px] uppercase tracking-wider">Agent 分析</span>
            <span className="ml-auto text-[9px] text-[#64748b]">
              {e.agent_source === "ai" ? "AI 推理" : e.agent_source === "system" ? "系统分析" : "规则引擎"}
            </span>
          </div>
          {agentInfo && (
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1" style={{ color: agentInfo.color }}>
                {agentInfo.icon}
                <span className="text-[11px] font-semibold">{agentInfo.label}</span>
              </span>
              <span className="text-[#64748b]">|</span>
              <span className="text-[10px] text-[#9ca3af]">
                置信度 {(e.agent_confidence! * 100).toFixed(0)}%
              </span>
            </div>
          )}

          {e.agent_reasoning_steps && e.agent_reasoning_steps.length > 0 && (
            <div className="mb-2">
              <div className="text-[#06b6d4] font-mono text-[9px] uppercase tracking-wider mb-1">推理链</div>
              <div className="space-y-1.5 border-l-2 border-[#2e4470] pl-2">
                {e.agent_reasoning_steps.map((step: ReasoningStep, i: number) => (
                  <div key={i}>
                    <div className="text-[10px] font-semibold text-[#e2e8f0]">{step.title}</div>
                    <div className="text-[10px] text-[#9ca3af] leading-relaxed">{step.content}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {e.agent_tool_calls && e.agent_tool_calls.length > 0 && (
            <details className="mb-2">
              <summary className="flex items-center gap-1 cursor-pointer text-[9px] text-[#64748b] hover:text-[#9ca3af]">
                <Wrench size={10} />
                <span>调用了 {e.agent_tool_calls.length} 个工具</span>
                <ChevronDown size={10} className="ml-auto" />
              </summary>
              <div className="mt-1 space-y-1 pl-2 border-l border-[#2e4470]">
                {e.agent_tool_calls.map((tc: ToolCallRecord, i: number) => (
                  <div key={i} className="text-[9px]">
                    <span className="text-[#06b6d4] font-mono">{tc.name}</span>
                    <span className="text-[#64748b] ml-1">
                      ({JSON.stringify(tc.args).slice(0, 60)}{JSON.stringify(tc.args).length > 60 ? "..." : ""})
                    </span>
                  </div>
                ))}
              </div>
            </details>
          )}

          <div className="text-[11px] text-[#9ca3af] leading-relaxed">
            {e.agent_reasoning || "—"}
          </div>
        </div>
      )}

      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">设备信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <DetailField label="设备名称" value={e.device_name ?? "—"} />
          <DetailField label="设备 ID" value={e.device_id ?? "—"} />
          <DetailField label="安装位置" value={e.install_position ?? "—"} />
          <DetailField label="线路区段" value={e.rail_section ?? "—"} />
          <DetailField label="设备状态" value={e.device_status ?? "—"} />
          <DetailField label="算法版本" value={e.algorithm_version ?? "—"} />
        </div>
      </div>

      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">异物信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <DetailField label="类型" value={e.foreign_body_type ?? "—"} />
          <DetailField label="尺寸" value={e.foreign_body_size ?? "—"} />
          <DetailField label="位置" value={e.foreign_body_position ?? "—"} />
          <DetailField label="检测事件" value={e.detect_event ?? "—"} />
        </div>
        <div className="mt-2">
          <div className="text-[#64748b] text-[10px] uppercase tracking-wider mb-1">置信度</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-[#152238] rounded overflow-hidden">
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
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">环境数据</div>
        <div className="grid grid-cols-3 gap-x-4 gap-y-2">
          <DetailField label="温度" value={`${e.env_temperature ?? "—"}℃`} />
          <DetailField label="湿度" value={e.env_humidity ?? "—"} />
          <DetailField label="光照" value={e.light_intensity ?? "—"} />
        </div>
      </div>

      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">时间信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <DetailField label="服务器时间" value={formatDateTime(e.server_time ?? "")} />
          <DetailField label="时间戳" value={e.timestamp?.toString() ?? "—"} />
        </div>
      </div>

      {needsReview && (
        <div className="flex flex-col gap-2 pt-2 border-t border-[#2e4470]">
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider">审批操作</div>
          <textarea
            value={notes}
            onChange={(ev) => onNotesChange(ev.target.value)}
            placeholder="备注（可选）..."
            className="w-full px-2 py-1.5 bg-[#152238] border border-[#2e4470] text-[#e5e7eb] font-mono text-[11px] resize-none focus:outline-none focus:border-[#06b6d4]"
            rows={2}
          />
          <div className="flex gap-2">
            <button
              onClick={() => onReview(e.alarm_id, "approve")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#10b981]/10 border border-[#10b981]/40 text-[#10b981] font-mono text-[11px] uppercase tracking-wider hover:bg-[#10b981]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
            >
              <CheckCircle size={12} />
              {isPending ? "处理中..." : "同意"}
            </button>
            <button
              onClick={() => onReview(e.alarm_id, "override")}
              disabled={isPending}
              className="flex-1 px-3 py-2 bg-[#f59e0b]/10 border border-[#f59e0b]/40 text-[#f59e0b] font-mono text-[11px] uppercase tracking-wider hover:bg-[#f59e0b]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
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
            <div className="text-[10px] text-[#ef4444] font-mono">{error}</div>
          )}
        </div>
      )}

      {!needsReview && (
        <div className="flex flex-col gap-2 pt-2 border-t border-[#2e4470]">
          <div className="flex gap-2">
            {e.alarm_status === "未确认" ? (
              <button
                onClick={() => onStatusChange(e.alarm_id, "已确认")}
                disabled={isPending}
                className="flex-1 px-3 py-2 bg-[#10b981]/10 border border-[#10b981]/40 text-[#10b981] font-mono text-[11px] uppercase tracking-wider hover:bg-[#10b981]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isPending ? "处理中..." : "确认告警"}
              </button>
            ) : (
              <button
                onClick={() => onStatusChange(e.alarm_id, "未确认")}
                disabled={isPending}
                className="flex-1 px-3 py-2 bg-[#f59e0b]/10 border border-[#f59e0b]/40 text-[#f59e0b] font-mono text-[11px] uppercase tracking-wider hover:bg-[#f59e0b]/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isPending ? "处理中..." : "撤销确认"}
              </button>
            )}
          </div>
          {error && (
            <div className="text-[10px] text-[#ef4444] font-mono">{error}</div>
          )}
        </div>
      )}

      {e.notes && (
        <div className="pt-2 border-t border-[#2e4470]">
          <div className="text-[#64748b] text-[10px] uppercase tracking-wider mb-1">备注</div>
          <div className="text-[11px] text-[#9ca3af]">{e.notes}</div>
        </div>
      )}

      <DecisionTimeline alarmId={e.alarm_id} />

      <SimilarCases alarmId={e.alarm_id} />
    </div>
  );
}

function DecisionTimeline({ alarmId }: { alarmId: string }) {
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
    <div className="pt-2 border-t border-[#2e4470]">
      <div className="flex items-center gap-1.5 text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">
        <History size={12} />
        决策历史
      </div>
      <div className="space-y-2 border-l-2 border-[#2e4470] pl-3">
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
                    <span className="text-[10px] font-semibold">{actionInfo.label}</span>
                  </span>
                )}
                <span className="text-[9px] text-[#64748b] font-mono">
                  {d.source === "ai" ? "AI" : d.source === "rule" ? "规则" : "系统"}
                </span>
                <span className="text-[9px] text-[#64748b] font-mono ml-auto">
                  {d.created_at?.slice(5, 16).replace("T", " ")}
                </span>
              </div>
              <div className="text-[10px] text-[#9ca3af] mt-0.5 leading-relaxed">{d.reasoning}</div>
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
                          className="text-[9px] font-mono text-[#06b6d4] hover:underline border border-[#2e4470] px-1 py-0.5"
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
                  <span className="text-[9px] px-1 py-0.5 border border-[#06b6d4]/40 text-[#06b6d4] font-mono">
                    人工: {humanLabel}
                  </span>
                  {d.human_notes && (
                    <span className="text-[9px] text-[#9ca3af]">{d.human_notes}</span>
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

function SimilarCases({ alarmId }: { alarmId: string }) {
  const [cases, setCases] = useState<SimilarCase[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSimilarCases(alarmId)
      .then((res) => {
        if (!cancelled) setCases(res.items);
      })
      .catch(() => {
        if (!cancelled) setCases([]);
      });
    return () => { cancelled = true; };
  }, [alarmId]);

  if (cases === null) {
    return (
      <div className="pt-2 border-t border-[#2e4470]">
        <div className="text-[#64748b] text-[10px] font-mono">[ 检索相似案例... ]</div>
      </div>
    );
  }

  if (cases.length === 0) return null;

  return (
    <div className="pt-2 border-t border-[#2e4470]">
      <div className="flex items-center gap-1.5 text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">
        <BookOpen size={12} />
        相似历史案例
      </div>
      <div className="space-y-1.5">
        {cases.map((c, i) => (
          <div key={c.source || i} className="flex items-center gap-2 bg-[#152238]/50 border border-[#2e4470] px-2 py-1.5">
            <span className="font-mono text-[10px] text-[#06b6d4] shrink-0">{c.source}</span>
            <span className="text-[11px] text-[#e5e7eb] truncate flex-1">{c.title || c.text}</span>
            <span className="font-mono text-[9px] text-[#f59e0b] shrink-0">{(c.score * 100).toFixed(0)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
