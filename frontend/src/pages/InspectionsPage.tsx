import { useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import KpiCard from "@/components/ui/KpiCard";
import StatusLight from "@/components/ui/StatusLight";
import { getInspections } from "@/services/api";
import type { Inspection } from "@/types/railway";

const PRIORITY_COLORS: Record<string, string> = {
  "高": "#ef4444",
  "中": "#f59e0b",
  "低": "#64748b",
};

const STATUS_GROUPS = [
  { key: "待执行", title: "待执行", code: "TODO", tone: "neutral" as const },
  { key: "执行中", title: "执行中", code: "DOING", tone: "amber" as const },
  { key: "已完成", title: "已完成", code: "DONE", tone: "emerald" as const },
];

export default function InspectionsPage() {
  const [tasks, setTasks] = useState<Inspection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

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
    return () => {
      cancelled = true;
    };
  }, []);

  const kpis = useMemo(() => {
    const total = tasks.length;
    const todo = tasks.filter((t) => t.status === "待执行").length;
    const doing = tasks.filter((t) => t.status === "执行中").length;
    const done = tasks.filter((t) => t.status === "已完成").length;
    return { total, todo, doing, done };
  }, [tasks]);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return tasks.find((t) => t.id === selectedId) || null;
  }, [tasks, selectedId]);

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
              : `${kpis.total} TASKS`
        }
      />

      {isLoading && (
        <div className="text-[11px] font-mono text-[#64748b] py-4">[ 加载巡检任务... ]</div>
      )}

      {error && !isLoading && (
        <div className="text-[11px] font-mono text-[#ef4444] py-4">[ 加载失败: {error} ]</div>
      )}

      <div className="grid grid-cols-4 gap-3 mb-3">
        <KpiCard code="TOTAL" label="总任务数" value={kpis.total.toString()} unit="项" tone="cyan" />
        <KpiCard code="TODO" label="待执行" value={kpis.todo.toString()} unit="项" tone="amber" />
        <KpiCard code="DOING" label="执行中" value={kpis.doing.toString()} unit="项" tone="amber" />
        <KpiCard code="DONE" label="已完成" value={kpis.done.toString()} unit="项" tone="emerald" />
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: selected ? "1fr 380px" : "1fr" }}>
        <div className="grid grid-cols-3 gap-3">
          {STATUS_GROUPS.map((col) => {
            const items = tasks.filter((t) => t.status === col.key);
            return (
              <Panel key={col.key} title={col.title} code={col.code} right={<span>{items.length}</span>}>
                <div className="flex flex-col gap-2 overflow-y-auto" style={{ maxHeight: "calc(100vh - 340px)" }}>
                  {items.map((it) => {
                    const isSelected = selectedId === it.id;
                    return (
                      <div
                        key={it.id}
                        onClick={() => setSelectedId(isSelected ? null : it.id)}
                        className={`border p-2.5 cursor-pointer transition-colors ${
                          isSelected
                            ? "border-[#06b6d4] bg-[#06b6d4]/10"
                            : "border-[#2e4470] bg-[#1a2f50]/60 hover:border-[#4a6590]"
                        }`}
                        style={{ borderRadius: 4 }}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ background: PRIORITY_COLORS[it.priority] }}
                            />
                            <span className="font-mono text-[10px] tracking-wider text-[#06b6d4]">{it.id}</span>
                          </div>
                          <StatusLight
                            tone={col.tone}
                            size={6}
                          />
                        </div>
                        <div className="mt-1.5 text-sm text-[#e5e7eb]">{it.title}</div>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#64748b]">
                          <span>{it.planned_start.slice(5)}</span>
                          <span className="text-[#9ca3af]">{it.assignee_type === "无人机" ? "🛸 " : "👤 "}{it.assignee_name}</span>
                        </div>
                        {it.status === "执行中" && (
                          <div className="mt-2">
                            <div className="flex items-center justify-between text-[10px] font-mono text-[#64748b] mb-1">
                              <span>进度</span>
                              <span>{it.progress}%</span>
                            </div>
                            <div className="h-1 bg-[#152238] rounded overflow-hidden">
                              <div
                                className="h-full bg-[#06b6d4] transition-all"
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

function TaskDetailContent({ task }: { task: Inspection }) {
  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex items-center gap-2">
        <span
          className="w-2 h-2 rounded-full"
          style={{ background: PRIORITY_COLORS[task.priority] }}
        />
        <span className="font-mono text-sm font-semibold text-[#e5e7eb]">{task.title}</span>
      </div>

      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">基本信息</div>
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
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">时间计划</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="计划开始" value={task.planned_start} />
          <Field label="计划结束" value={task.planned_end} />
          <Field label="实际开始" value={task.actual_start || "未开始"} />
          <Field label="实际结束" value={task.actual_end || "进行中"} />
        </div>
      </div>

      {task.status === "执行中" && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">执行进度</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-[#152238] rounded overflow-hidden">
              <div
                className="h-full bg-[#06b6d4] transition-all"
                style={{ width: `${task.progress}%` }}
              />
            </div>
            <span className="font-mono text-[11px] text-[#06b6d4]">{task.progress}%</span>
          </div>
        </div>
      )}

      {task.result && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">执行结果</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 mb-2">
            <Field label="发现问题数" value={task.result.issues_found.toString()} />
            <Field label="拍摄照片数" value={task.result.images_count.toString()} />
          </div>
          <div className="bg-[#1a2f50] border border-[#2e4470] p-2 font-mono text-[11px] text-[#9ca3af] leading-relaxed" style={{ borderRadius: 4 }}>
            {task.result.description}
          </div>
        </div>
      )}

      <div className="text-[10px] font-mono text-[#64748b]">
        创建于 {task.created_at}
      </div>
    </div>
  );
}

function Field({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[#64748b] text-[10px] uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-mono text-[11px]" style={{ color: tone ?? "#e5e7eb" }}>{value}</div>
    </div>
  );
}
