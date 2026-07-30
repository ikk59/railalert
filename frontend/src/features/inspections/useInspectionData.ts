import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  DispatchTask,
  ScheduleEventData,
  InspectionRecommendation,
} from "@/types/railway";
import {
  getDispatchTasks,
  getDispatchSchedule,
  getInspectionScheduling,
  createDispatchTask,
  updateScheduleItem as updateScheduleItemApi,
  replanSchedule as replanScheduleApi,
  applySuggestion as applySuggestionApi,
} from "@/services/api";
import type {
  PatrolTask,
  GanttScheduleItem,
  AgentSuggestion,
} from "./types";
import type { NewTaskData } from "./components/CreateTaskModal";
import {
  adaptTask,
  adaptSchedule,
  adaptSuggestion,
  deriveSuggestions,
} from "./adapters";

interface RawData {
  tasks: DispatchTask[];
  schedule: ScheduleEventData[];
  recommendations: InspectionRecommendation[];
}

const EMPTY: RawData = { tasks: [], schedule: [], recommendations: [] };

export function useInspectionData() {
  const [raw, setRaw] = useState<RawData>(EMPTY);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sugStatus, setSugStatus] = useState<Record<string, "APPLIED" | "DISMISSED">>({});

  const loadAll = useCallback(async (silent = false) => {
    try {
      const [tasks, schedule, scheduling] = await Promise.all([
        getDispatchTasks(),
        getDispatchSchedule(),
        getInspectionScheduling(),
      ]);
      setRaw({
        tasks,
        schedule,
        recommendations: scheduling.recommendations,
      });
      setIsLoading(false);
      if (!silent) setError(null);
    } catch (err) {
      setIsLoading(false);
      if (!silent) setError(err instanceof Error ? err.message : "加载失败");
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      loadAll();
    }, 0);
    const interval = window.setInterval(() => loadAll(true), 15000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [loadAll]);

  const tasks = useMemo(() => raw.tasks.map(adaptTask), [raw.tasks]);
  const scheduleItems = useMemo(() => raw.schedule.map(adaptSchedule), [raw.schedule]);
  const suggestions = useMemo(() => {
    const base = [
      ...deriveSuggestions(tasks),
      ...raw.recommendations.map(adaptSuggestion),
    ];
    return base.map((s) => (sugStatus[s.id] ? { ...s, status: sugStatus[s.id] } : s));
  }, [tasks, raw.recommendations, sugStatus]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedId) ?? null,
    [tasks, selectedId],
  );

  const selectTask = useCallback((task: PatrolTask | null) => {
    setSelectedId(task?.id ?? null);
  }, []);

  const createTask = useCallback(
    async (data: NewTaskData) => {
      await createDispatchTask({
        lineType: data.lineType,
        assigneeName: data.assigneeName,
        roleType: data.roleType,
        mileageRange: data.mileageRange,
        priority: data.priority,
      });
      await loadAll(true);
    },
    [loadAll],
  );

  const persistScheduleChange = useCallback(
    async (item: GanttScheduleItem) => {
      await updateScheduleItemApi(item.id, {
        start_time: item.startTime,
        end_time: item.endTime,
      });
      await loadAll(true);
    },
    [loadAll],
  );

  const replan = useCallback(async () => {
    await replanScheduleApi();
    await loadAll(true);
  }, [loadAll]);

  const applySuggestion = useCallback(
    async (sug: AgentSuggestion) => {
      await applySuggestionApi({
        rail_section: sug.railSection ?? "上行线",
        suggested_action: sug.suggestedAction ?? sug.actionType,
        priority: sug.priority === "HIGH" ? "高" : sug.priority === "LOW" ? "低" : "中",
      });
      setSugStatus((prev) => ({ ...prev, [sug.id]: "APPLIED" }));
      await loadAll(true);
    },
    [loadAll],
  );

  const dismissSuggestion = useCallback((id: string) => {
    setSugStatus((prev) => ({ ...prev, [id]: "DISMISSED" }));
  }, []);

  return {
    tasks,
    scheduleItems,
    suggestions,
    selectedTask,
    selectTask,
    isLoading,
    error,
    createTask,
    persistScheduleChange,
    replan,
    applySuggestion,
    dismissSuggestion,
  };
}
