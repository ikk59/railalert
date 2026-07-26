import { useEffect, useMemo, useState } from "react";
import { TrafficCone } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import KpiCard from "@/components/ui/KpiCard";
import StatusLight from "@/components/ui/StatusLight";
import RailwayMap from "@/components/ui/RailwayMap";
import { getInspections, getInspectionScheduling } from "@/services/api";
import type { Inspection, SchedulingData, SchedulingUrgency } from "@/types/railway";
import { useEvents } from "@/hooks/useEvents";

const PRIORITY_COLORS: Record<string, string> = {
  "高": "#dc2626",
  "中": "#d97706",
  "低": "#64748b",
};

const STATUS_GROUPS = [
  { key: "待执行", title: "待执行", code: "TODO", tone: "neutral" as const },
  { key: "执行中", title: "执行中", code: "DOING", tone: "amber" as const },
  { key: "已完成", title: "已完成", code: "DONE", tone: "emerald" as const },
];

const URGENCY_META: Record<SchedulingUrgency, { label: string; color: string }> = {
  high: { label: "优先", color: "#dc2626" },
  medium: { label: "关注", color: "#d97706" },
  low: { label: "常规", color: "#64748b" },
};

export default function InspectionsPage() {
  const [tasks, setTasks] = useState<Inspection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState<SchedulingData | null>(null);
  const [focusSection, setFocusSection] = useState<string | null>(null);
  const { events } = useEvents();

  useEffect(() => {
    let cancelled = false;
    getInspections()
      .then((data) => {
        if (!cancelled) {
          setTasks(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    getInspectionScheduling()
      .then((data) => {
        if (!cancelled) setScheduling(data);
      })
      .catch(() => {
        if (!cancelled) setScheduling(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const taskCounts = useMemo(() => {
    return {
      total: tasks.length,
      todo: tasks.filter((t) => t.status === "待执行").length,
    };
  }, [tasks]);

  const sk = scheduling?.kpis;

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return tasks.find((t) => t.id === selectedId) || null;
  }, [tasks, selectedId]);

  function handleRecommendationClick(section: string, relatedTaskId: string | null) {
    const next = focusSection === section ? null : section;
    setFocusSection(next);
    if (next && relatedTaskId) {
      setSelectedId(relatedTaskId);
    }
  }

  return (
    <div>
      <PageHeader
        code="03 · INSPECTIONS"
        title="巡检任务管理"
        count={
          isLoading
            ? "LOADING..."
            : error
              ? `ERROR · ${error}`
              : `${taskCounts.total} TASKS`
        }
      />

      {isLoading && (
        <div className="text-[11px] font-mono text-[#64748b] py-4">[ 加载巡检任务... ]</div>
      )}

      {error && !isLoading && (
        <div className="text-[11px] font-mono text-[#dc2626] py-4">[ 加载失败: {error} ]</div>
      )}

      <div className="grid grid-cols-4 gap-3 mb-3">
        <KpiCard
          code="ONLINE"
          label="在线设备"
          value={sk ? sk.online_devices.toString() : "—"}
          unit={sk ? `/ ${sk.total_devices}` : undefined}
          tone="cyan"
        />
        <KpiCard
          code="MONITORING"
          label="Agent 监控中"
          value={sk ? sk.agent_monitoring.toString() : "—"}
          unit="区段"
          tone="emerald"
        />
        <KpiCard
          code="ANOMALY"
          label="今日异常"
          value={sk ? sk.today_anomalies.toString() : "—"}
          unit="起"
          tone="red"
        />
        <KpiCard
          code="PENDING"
          label="待巡检"
          value={(sk ? sk.pending_inspections : taskCounts.todo).toString()}
          unit="项"
          tone="amber"
        />
      </div>

      <RailwayMap events={events} className="mb-3" />

      {scheduling && scheduling.recommendations.length > 0 && (
        <Panel
          title="决策Agent · 巡检调度建议"
          code="DECISION · SCHEDULING"
          className="mb-3"
          right={<span>更新于 {scheduling.generated_at.slice(5)}</span>}
        >
          <div className="flex flex-wrap gap-2">
            {scheduling.recommendations.map((rec) => {
              const meta = URGENCY_META[rec.urgency];
              const active = focusSection === rec.rail_section;
              return (
                <div
                  key={rec.rail_section}
                  onClick={() => handleRecommendationClick(rec.rail_section, rec.related_task_id)}
                  className={`flex-1 min-w-[220px] border p-2.5 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#0066ff]/10"
                      : "bg-[#f1f5f9] hover:border-[#cbd5e1]"
                  }`}
                  style={{ borderRadius: 4, borderColor: active ? "#0066ff" : "#e2e8f0" }}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] tracking-wider text-[#0066ff]">
                        {rec.rail_section}
                      </span>
                      <span className="flex items-center gap-0.5 font-mono text-[11px] px-1 py-px" style={{ color: "#059669", background: "#0596691a", border: "1px solid #05966940", borderRadius: 2 }}>
                        <TrafficCone size={8} /> 决策Agent
                      </span>
                    </span>
                    <span
                      className="font-mono text-[11px] px-1.5 py-0.5 rounded-sm"
                      style={{ color: meta.color, background: `${meta.color}1a`, border: `1px solid ${meta.color}55` }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-[#475569] leading-relaxed">{rec.reason}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <LevelDot count={rec.level_breakdown["紧急告警"]} color="#dc2626" />
                      <LevelDot count={rec.level_breakdown["重要告警"]} color="#ea580c" />
                      <LevelDot count={rec.level_breakdown["一般告警"]} color="#eab308" />
                    </div>
                    <span className="text-[11px] font-mono" style={{ color: meta.color }}>
                      {rec.suggested_action}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      <div className="grid gap-3" style={{ gridTemplateColumns: selected ? "1fr 380px" : "1fr" }}>
        <div className="grid grid-cols-3 gap-3">
          {STATUS_GROUPS.map((col) => {
            const items = tasks.filter((t) => t.status === col.key);
            return (
              <Panel key={col.key} title={col.title} code={col.code} right={<span>{items.length}</span>}>
                <div className="flex flex-col gap-2 overflow-y-auto" style={{ maxHeight: "calc(100vh - 340px)" }}>
                  {items.map((it) => {
                    const isSelected = selectedId === it.id;
                    const dimmed = focusSection !== null && it.rail_section !== focusSection;
                    return (
                      <div
                        key={it.id}
                        onClick={() => setSelectedId(isSelected ? null : it.id)}
                        className={`border p-2.5 cursor-pointer transition-colors ${
                          isSelected
                            ? "border-[#0066ff] bg-[#0066ff]/10"
                            : "border-[#e2e8f0] bg-[#f1f5f9] hover:border-[#cbd5e1]"
                        }`}
                        style={{ borderRadius: 4, opacity: dimmed ? 0.35 : 1 }}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ background: PRIORITY_COLORS[it.priority] }}
                            />
                            <span className="font-mono text-[11px] tracking-wider text-[#0066ff]">{it.id}</span>
                          </div>
                          <StatusLight
                            tone={col.tone}
                            size={6}
                          />
                        </div>
                        <div className="mt-1.5 text-sm text-[#0f172a]">{it.title}</div>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#64748b]">
                          <span>{it.planned_start.slice(5)}</span>
                          <span className="text-[#475569]">{it.assignee_type === "无人机" ? "🛸 " : "👤 "}{it.assignee_name}</span>
                        </div>
                        {it.status === "执行中" && (
                          <div className="mt-2">
                            <div className="flex items-center justify-between text-[11px] font-mono text-[#64748b] mb-1">
                              <span>进度</span>
                              <span>{it.progress}%</span>
                            </div>
                            <div className="h-1 bg-[#e2e8f0] rounded overflow-hidden">
                              <div
                                className="h-full bg-[#0066ff] transition-all"
                                style={{ width: `${it.progress}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {items.length === 0 && (
                    <div className="text-[11px] text-[#64748b] text-center py-4 font-mono">[ 空闲 ]</div>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>

        {selected && (
          <Panel title="任务详情" code={selected.id} className="self-start">
            <TaskDetailContent task={selected} />
          </Panel>
        )}
      </div>
    </div>
  );
}

function LevelDot({ count, color }: { count: number; color: string }) {
  return (
    <span className="flex items-center gap-1 text-[#475569]">
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {count}
    </span>
  );
}

function TaskDetailContent({ task }: { task: Inspection }) {
  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex items-center gap-2">
        <span
          className="w-2 h-2 rounded-full"
          style={{ background: PRIORITY_COLORS[task.priority] }}
        />
        <span className="font-mono text-sm font-semibold text-[#0f172a]">{task.title}</span>
      </div>

      <div>
        <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">基本信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="任务 ID" value={task.id} />
          <Field label="线路区段" value={task.rail_section} />
          <Field label="巡检区域" value={task.area} />
          <Field label="执行人" value={`${task.assignee_type} · ${task.assignee_name}`} />
          <Field label="优先级" value={task.priority} tone={PRIORITY_COLORS[task.priority]} />
          <Field label="状态" value={task.status} />
        </div>
      </div>

      <div>
        <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">时间计划</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="计划开始" value={task.planned_start} />
          <Field label="计划结束" value={task.planned_end} />
          <Field label="实际开始" value={task.actual_start || "未开始"} />
          <Field label="实际结束" value={task.actual_end || "进行中"} />
        </div>
      </div>

      {task.status === "执行中" && (
        <div>
          <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">执行进度</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-[#e2e8f0] rounded overflow-hidden">
              <div
                className="h-full bg-[#0066ff] transition-all"
                style={{ width: `${task.progress}%` }}
              />
            </div>
            <span className="font-mono text-[11px] text-[#0066ff]">{task.progress}%</span>
          </div>
        </div>
      )}

      {task.result && (
        <div>
          <div className="text-[#0066ff] font-mono text-[11px] uppercase tracking-wider mb-2">执行结果</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 mb-2">
            <Field label="发现问题数" value={task.result.issues_found.toString()} />
            <Field label="拍摄照片数" value={task.result.images_count.toString()} />
          </div>
          <div className="bg-[#f8fafc] border border-[#e2e8f0] p-2 font-mono text-[11px] text-[#475569] leading-relaxed" style={{ borderRadius: 4 }}>
            {task.result.description}
          </div>
        </div>
      )}

      <div className="text-[11px] font-mono text-[#64748b]">
        创建于 {task.created_at}
      </div>
    </div>
  );
}

function Field({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[#64748b] text-[11px] uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-mono text-[11px]" style={{ color: tone ?? "#0f172a" }}>{value}</div>
    </div>
  );
}
