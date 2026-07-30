import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import { LEVEL_COLORS, LEVEL_LABEL } from "@/types/railway";
import { useEvents } from "@/hooks/useEvents";
import { updateAlertStatus, reviewAlert, getAgentStats } from "@/services/api";
import type { AlertStatus, ReviewAction, ReviewStatus, AgentStats } from "@/types/railway";
import AgentStatusBar from "@/features/agents/AgentStatusBar";
import AlertDetail from "@/features/alerts/AlertDetail";
import AlertGroupList from "@/features/alerts/AlertGroupList";
import { ACTION_LABELS, REVIEW_STATUS_LABELS } from "@/features/alerts/constants";
import { formatTime } from "@/utils/format";
import { CheckCircle, XCircle, Eye, Clock } from "lucide-react";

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

export default function AlertsPage() {
  const { events, setEvents, isLoading } = useEvents();
  const [searchParams] = useSearchParams();
  const [levelFilter, setLevelFilter] = useState("all");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"flat" | "grouped">("flat");
  // 支持 /alerts?alarm_id=... 深链（如知识库引用时间线跳转）
  const [selectedId, setSelectedId] = useState<string | null>(
    () => searchParams.get("alarm_id")
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [agentStats, setAgentStats] = useState<AgentStats | null>(null);

  useEffect(() => {
    getAgentStats().then(setAgentStats).catch(() => {});
  }, []);

  const sections = useMemo(() => {
    const set = new Set(events.map(e => e.rail_section).filter(Boolean));
    return Array.from(set).sort();
  }, [events]);

  const devices = useMemo(() => {
    let src = events;
    if (sectionFilter !== "all") {
      src = src.filter(e => e.rail_section === sectionFilter);
    }
    const set = new Set(src.map(e => e.device_id).filter(Boolean));
    return Array.from(set).sort();
  }, [events, sectionFilter]);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (levelFilter !== "all" && e.alarm_level !== levelFilter) return false;
      if (reviewFilter !== "all" && e.review_status !== reviewFilter) return false;
      if (sectionFilter !== "all" && e.rail_section !== sectionFilter) return false;
      if (deviceFilter !== "all" && e.device_id !== deviceFilter) return false;
      return true;
    });
  }, [events, levelFilter, reviewFilter, sectionFilter, deviceFilter]);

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
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setPendingId(null);
    }
  };

  const handleReview = async (alarmId: string, action: ReviewAction) => {
    setPendingId(alarmId);
    setActionError(null);
    const reviewMap: Record<ReviewAction, ReviewStatus> = {
      approve: "approved",
      override: "overridden",
      dismiss: "dismissed",
    };
    try {
      await reviewAlert(alarmId, action, reviewNotes || undefined);
      setEvents((prev) =>
        prev.map((e) => {
          if (e.alarm_id !== alarmId) return e;
          const statusMap: Record<ReviewAction, AlertStatus> = {
            approve: "已确认",
            override: "已驳回",
            dismiss: "已忽略",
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
      setReviewFilter(reviewMap[action]);
      getAgentStats().then(setAgentStats).catch(() => {});
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        code="02 · EVENTS"
        title="智能事件中心"
        count={`${events.length} EVENTS · ${openCount} OPEN · ${pendingCount} PENDING`}
      />

      <AgentStatusBar stats={agentStats} />

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <select
          value={sectionFilter}
          onChange={(ev) => { setSectionFilter(ev.target.value); setDeviceFilter("all"); }}
          className="px-2 py-1.5 font-mono text-[13px] border border-[#e2e8f0] bg-white text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
          style={{ borderRadius: 3 }}
        >
          <option value="all">全部区段</option>
          {sections.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={deviceFilter}
          onChange={(ev) => setDeviceFilter(ev.target.value)}
          className="px-2 py-1.5 font-mono text-[13px] border border-[#e2e8f0] bg-white text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
          style={{ borderRadius: 3 }}
        >
          <option value="all">全部设备</option>
          {devices.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <span className="w-px h-5 bg-[#e2e8f0] mx-1" />
        {LEVEL_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setLevelFilter(f.key)}
            className={`px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border transition-colors ${
              levelFilter === f.key
                ? "bg-[#0066ff]/15 border-[#0066ff] text-[#0066ff]"
                : "border-[#e2e8f0] text-[#475569] hover:border-[#cbd5e1] hover:text-[#0f172a]"
            }`}
          >
            {f.label}
          </button>
        ))}
        <span className="w-px h-5 bg-[#e2e8f0] mx-1" />
        {REVIEW_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setReviewFilter(f.key)}
            className={`px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border transition-colors flex items-center gap-1 ${
              reviewFilter === f.key
                ? "bg-[#0066ff]/15 border-[#0066ff] text-[#0066ff]"
                : "border-[#e2e8f0] text-[#475569] hover:border-[#cbd5e1] hover:text-[#0f172a]"
            }`}
          >
            {f.icon}
            {f.label}
            {f.key === "pending_review" && pendingCount > 0 && (
              <span className="ml-1 px-1 py-0 text-[13px] bg-[#0066ff]/20 text-[#0066ff] rounded">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
        <span className="w-px h-5 bg-[#e2e8f0] mx-1" />
        <div className="flex items-center border border-[#e2e8f0]" style={{ borderRadius: 3 }}>
          <button
            onClick={() => setViewMode("flat")}
            className={`px-2 py-1 font-mono text-[13px] transition-colors ${
              viewMode === "flat"
                ? "bg-[#0066ff]/15 text-[#0066ff]"
                : "text-[#475569] hover:text-[#0f172a] hover:bg-[#f1f5f9]"
            }`}
          >
            ≡ 平铺
          </button>
          <button
            onClick={() => setViewMode("grouped")}
            className={`px-2 py-1 font-mono text-[13px] transition-colors border-l border-[#e2e8f0] ${
              viewMode === "grouped"
                ? "bg-[#0066ff]/15 text-[#0066ff]"
                : "text-[#475569] hover:text-[#0f172a] hover:bg-[#f1f5f9]"
            }`}
          >
            ⊞ 分组
          </button>
        </div>
        <span className="ml-auto font-mono text-[13px] text-[#64748b]">
          {filtered.length} / {events.length}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Panel
          title="告警列表"
          code={viewMode === "grouped" ? "GROUP · VIEW" : "EVENT · DESC"}
          className="col-span-2"
          right={<span>{isLoading ? "加载中..." : viewMode === "grouped" ? "按区段分组" : "时间倒序"}</span>}
        >
          {viewMode === "grouped" ? (
            <AlertGroupList
              alerts={filtered}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          ) : (
          <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 320px)" }}>
            <table className="w-full font-mono text-xs">
              <thead>
                <tr className="text-left text-[13px] uppercase tracking-wider text-[#64748b] border-b border-[#e2e8f0] sticky top-0 bg-[#ffffff]">
                  <th className="py-2 font-normal">时间</th>
                  <th className="py-2 font-normal">位置</th>
                  <th className="py-2 font-normal">等级</th>
                  <th className="py-2 font-normal">Agent 建议</th>
                  <th className="py-2 font-normal">置信度</th>
                  <th className="py-2 font-normal">审批状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]/60">
                {filtered.map((e) => {
                  const c = LEVEL_COLORS[e.alarm_level] || { dot: "#64748B", text: "#64748B" };
                  const isSelected = selectedId === e.alarm_id;
                  const agentInfo = e.agent_action ? ACTION_LABELS[e.agent_action] : null;
                  const reviewInfo = e.review_status ? REVIEW_STATUS_LABELS[e.review_status] : null;
                  return (
                    <tr
                      key={e.alarm_id}
                      onClick={() => setSelectedId(e.alarm_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#0066ff]/10"
                          : e.review_status === "pending_review"
                          ? "hover:bg-[#0066ff]/[0.03] border-l-2 border-l-[#0066ff]/40"
                          : "hover:bg-[#f1f5f9]"
                      }`}
                    >
                      <td className="py-2 text-[#475569] tabular-nums">{formatTime(e.timestamp)}</td>
                      <td className="py-2 text-[#0f172a]">{e.install_position}</td>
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
                            <span className="text-[13px]">{agentInfo.label}</span>
                          </span>
                        ) : (
                          <span className="text-[#64748b] text-[13px]">—</span>
                        )}
                      </td>
                      <td className="py-2">
                        <div className="flex items-center gap-1.5">
                          <div className="w-12 h-1 bg-[#e2e8f0] rounded overflow-hidden">
                            <div
                              className="h-full rounded"
                              style={{
                                width: `${(e.agent_confidence ?? e.confidence) * 100}%`,
                                backgroundColor: (e.agent_confidence ?? e.confidence) > 0.7 ? "#059669" : (e.agent_confidence ?? e.confidence) > 0.4 ? "#d97706" : "#dc2626",
                              }}
                            />
                          </div>
                          <span className="text-[13px] tabular-nums text-[#475569]">
                            {((e.agent_confidence ?? e.confidence) * 100).toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2">
                        {reviewInfo ? (
                          <span
                            className="text-[13px] px-1.5 py-0.5 border"
                            style={{ borderColor: `${reviewInfo.color}40`, color: reviewInfo.color }}
                          >
                            {reviewInfo.label}
                          </span>
                        ) : (
                          <span className="text-[#64748b] text-[13px]">—</span>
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
          )}
        </Panel>

        <div className="relative" style={{ height: "calc(100vh - 320px)" }}>
          <Panel
            title="告警详情"
            code={selected ? selected.alarm_id : "—"}
            className="absolute inset-0"
          >
            {selected ? (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <AlertDetail
                  event={selected}
                  isPending={pendingId === selected.alarm_id}
                  error={actionError}
                  notes={reviewNotes}
                  onNotesChange={setReviewNotes}
                  onStatusChange={handleStatusChange}
                  onReview={handleReview}
                />
              </div>
            ) : (
              <div className="py-12 text-center text-[#64748b] text-xs font-mono">
                选择一条告警查看详情
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
