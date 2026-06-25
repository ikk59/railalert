import { useMemo, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import { LEVEL_COLORS, LEVEL_LABEL } from "@/types/railway";
import { useEvents } from "@/hooks/useEvents";
import { updateAlertStatus } from "@/services/api";
import type { RailwayEvent, AlertStatus } from "@/types/railway";

const LEVEL_FILTERS = [
  { key: "all", label: "全部" },
  { key: "紧急告警", label: "紧急" },
  { key: "重要告警", label: "重要" },
  { key: "一般告警", label: "一般" },
];

const STATUS_FILTERS = [
  { key: "all", label: "全部" },
  { key: "未确认", label: "未确认" },
  { key: "已确认", label: "已确认" },
];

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

export default function AlertsPage() {
  const { events, setEvents, isLoading } = useEvents();
  const [levelFilter, setLevelFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (levelFilter !== "all" && e.alarm_level !== levelFilter) return false;
      if (statusFilter !== "all" && e.alarm_status !== statusFilter) return false;
      return true;
    });
  }, [events, levelFilter, statusFilter]);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return events.find((e) => e.alarm_id === selectedId) || null;
  }, [events, selectedId]);

  const handleStatusChange = async (alarmId: string, status: AlertStatus) => {
    setPendingId(alarmId);
    setActionError(null);
    try {
      const updated = await updateAlertStatus(alarmId, status);
      // Optimistically update local state; real-time SSE broadcast will reconcile.
      setEvents((prev) => prev.map((e) => (e.alarm_id === alarmId ? updated : e)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "MOCK_MODE_NO_BACKEND") {
        // Mock mode has no backend persistence; update local state only.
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

  const openCount = events.filter((e) => e.alarm_status === "未确认").length;

  return (
    <div>
      <PageHeader
        code="02 · ALERTS"
        title="告警管理"
        count={`${events.length} EVENTS · ${openCount} OPEN`}
      />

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
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setStatusFilter(f.key)}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider border transition-colors ${
              statusFilter === f.key
                ? "bg-[#06b6d4]/15 border-[#06b6d4] text-[#06b6d4]"
                : "border-[#2e4470] text-[#9ca3af] hover:border-[#4a6590] hover:text-[#e5e7eb]"
            }`}
          >
            {f.label}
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
          <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 280px)" }}>
            <table className="w-full font-mono text-xs">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-[#64748b] border-b border-[#2e4470] sticky top-0 bg-[#1c2d4a]">
                  <th className="py-2 font-normal">时间</th>
                  <th className="py-2 font-normal">位置</th>
                  <th className="py-2 font-normal">等级</th>
                  <th className="py-2 font-normal">类型</th>
                  <th className="py-2 font-normal">置信度</th>
                  <th className="py-2 font-normal">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2e4470]/60">
                {filtered.map((e) => {
                  const c = LEVEL_COLORS[e.alarm_level] || { dot: "#64748B", text: "#64748B" };
                  const isSelected = selectedId === e.alarm_id;
                  return (
                    <tr
                      key={e.alarm_id}
                      onClick={() => setSelectedId(e.alarm_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#06b6d4]/10"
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
                      <td className="py-2 text-[#9ca3af]">{e.foreign_body_type || "—"}</td>
                      <td className="py-2 tabular-nums" style={{ color: e.confidence > 0.9 ? "#10B981" : e.confidence > 0.7 ? "#F59E0B" : "#64748B" }}>
                        {(e.confidence * 100).toFixed(1)}%
                      </td>
                      <td className="py-2">
                        <span className={`text-[10px] px-1.5 py-0.5 border ${
                          e.alarm_status === "未确认"
                            ? "border-[#ef4444]/40 text-[#ef4444]"
                            : "border-[#10b981]/40 text-[#10b981]"
                        }`}>
                          {e.alarm_status}
                        </span>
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
              onStatusChange={handleStatusChange}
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
  onStatusChange: (alarmId: string, status: AlertStatus) => Promise<void>;
}

function DetailContent({ event: e, isPending, error, onStatusChange }: DetailContentProps) {
  const c = LEVEL_COLORS[e.alarm_level] || { dot: "#64748B", text: "#64748B", bar: "#64748B" };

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
    </div>
  );
}
