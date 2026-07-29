import { useState, useEffect, useCallback } from 'react';
import type { DispatchTask, SubjectSpecsData, EquipmentItem, ScheduleEventData } from '@/types/railway';
import { getDispatchTasks, getSubjectSpecs, getEquipment, getDispatchSchedule } from '@/services/api';

interface DispatchDataState {
  tasks: DispatchTask[];
  specs: SubjectSpecsData | null;
  equipment: EquipmentItem[];
  schedule: ScheduleEventData[];
  isLoading: boolean;
  error: string | null;
}

export function useDispatchData(selectedId: string | null) {
  const [state, setState] = useState<DispatchDataState>({
    tasks: [],
    specs: null,
    equipment: [],
    schedule: [],
    isLoading: true,
    error: null,
  });

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const [tasks, equipment, schedule] = await Promise.all([
        getDispatchTasks(),
        getEquipment(),
        getDispatchSchedule(),
      ]);
      setState((prev) => ({ ...prev, tasks, equipment, schedule, isLoading: false }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: silent ? prev.error : err instanceof Error ? err.message : '加载失败',
      }));
    }
  }, []);

  useEffect(() => {
    loadAll();
    const interval = setInterval(() => loadAll(true), 15000);
    return () => clearInterval(interval);
  }, [loadAll]);

  useEffect(() => {
    if (!selectedId) {
      setState((prev) => ({ ...prev, specs: null }));
      return;
    }
    const task = state.tasks.find((t) => t.id === selectedId);
    if (!task) return;

    let cancelled = false;
    getSubjectSpecs(task.truck_id)
      .then((specs) => {
        if (!cancelled) setState((prev) => ({ ...prev, specs }));
      })
      .catch(() => {
        if (!cancelled) setState((prev) => ({ ...prev, specs: null }));
      });
    return () => { cancelled = true; };
  }, [selectedId, state.tasks]);

  return state;
}
