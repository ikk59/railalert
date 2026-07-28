import { useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";
import KpiCard from "@/components/ui/KpiCard";
import InspectionGantt from "@/features/inspections/InspectionGantt";
import AgentDecisionLog from "@/features/inspections/AgentDecisionLog";
import SchedulingCards from "@/features/inspections/SchedulingCards";
import TaskDetailPanel from "@/features/inspections/TaskDetailPanel";
import { getInspections, getInspectionScheduling } from "@/services/api";
import type { Inspection, InspectionRecommendation, SchedulingData } from "@/types/railway";

function formatDateTime(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${h}:${min}`;
}

export default function InspectionsPage() {
  const [tasks, setTasks] = useState<Inspection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState<SchedulingData | null>(null);
  const [timeRange, setTimeRange] = useState<"1d" | "3d" | "7d">("3d");
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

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

  const filteredRecommendations = useMemo(() => {
    if (!scheduling) return [];
    return scheduling.recommendations.filter(
      (rec) => !approvedIds.has(rec.rail_section) && !dismissedIds.has(rec.rail_section)
    );
  }, [scheduling, approvedIds, dismissedIds]);

  function handleApprove(rec: InspectionRecommendation) {
    setApprovedIds((prev) => new Set(prev).add(rec.rail_section));
    
    const existingTask = tasks.find((t) => t.rail_section === rec.rail_section);
    const assigneeType = existingTask?.assignee_type || "人工";
    const assigneeName = existingTask?.assignee_name || "值班员";
    
    const now = new Date();
    const startTime = new Date(now.getTime() + 60 * 60 * 1000);
    const endTime = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    
    const newTask: Inspection = {
      id: `APPROVED-${Date.now()}`,
      title: `${rec.rail_section} 临时巡检`,
      rail_section: rec.rail_section,
      area: "待分配",
      planned_start: formatDateTime(startTime),
      planned_end: formatDateTime(endTime),
      actual_start: null,
      actual_end: null,
      assignee_type: assigneeType,
      assignee_name: assigneeName,
      status: "待执行",
      priority: rec.urgency === "high" ? "高" : rec.urgency === "medium" ? "中" : "低",
      progress: 0,
      result: null,
      created_at: formatDateTime(now),
    };
    
    setTasks((prev) => [...prev, newTask]);
  }

  function handleDismiss(rec: InspectionRecommendation) {
    setDismissedIds((prev) => new Set(prev).add(rec.rail_section));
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
        <div className="text-[13px] font-mono text-[#64748b] py-4">[ 加载巡检任务... ]</div>
      )}

      {error && !isLoading && (
        <div className="text-[13px] font-mono text-[#dc2626] py-4">[ 加载失败: {error} ]</div>
      )}

      {scheduling && <AgentDecisionLog recommendations={scheduling.recommendations} />}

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

      <div className="grid gap-3 mb-3" style={{ gridTemplateColumns: selected ? "1fr 380px" : "1fr", maxHeight: 520, overflow: "auto" }}>
        <InspectionGantt
          tasks={tasks}
          selectedId={selectedId}
          onSelect={setSelectedId}
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          scheduling={scheduling}
        />
        {selected && (
          <TaskDetailPanel task={selected} onClose={() => setSelectedId(null)} />
        )}
      </div>

      {scheduling && filteredRecommendations.length > 0 && (
        <SchedulingCards
          recommendations={filteredRecommendations}
          approvedIds={approvedIds}
          dismissedIds={dismissedIds}
          onApprove={handleApprove}
          onDismiss={handleDismiss}
        />
      )}
    </div>
  );
}
