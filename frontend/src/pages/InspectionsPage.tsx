import { useState, useMemo } from "react";
import PageHeader from "@/components/ui/PageHeader";
import { useDispatchData } from "@/hooks/useDispatchData";
import {
  DispatchQueue,
  RailwayMap,
  SubjectSpecsPanel,
  EquipmentPanel,
  PatrolSchedule,
} from "@/features/inspections/dashboard";
import VoiceFAB from "@/features/voice/VoiceFAB";
import QuickAnswerBar from "@/features/voice/QuickAnswerBar";

export default function InspectionsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const { tasks, specs, equipment, schedule, isLoading, error } = useDispatchData(selectedId);

  const selectedTask = useMemo(() => {
    if (!selectedId) return null;
    return tasks.find((t) => t.id === selectedId) || null;
  }, [tasks, selectedId]);

  const selectedSubjectId = selectedTask?.truck_id || null;

  return (
    <div className="flex flex-col h-full gap-2.5">
      <PageHeader
        code="03 · INSPECTIONS"
        title="巡检任务仪表盘"
        count={
          isLoading
            ? "LOADING..."
            : error
              ? `ERROR`
              : `${tasks.length} TASKS`
        }
        badge={
          <span className="text-[10px] font-mono px-2 py-0.5 rounded border bg-amber-50 text-amber-700 border-amber-200">
            数字孪生 · 模拟态势
          </span>
        }
      />

      {error && !isLoading && (
        <div className="text-[12px] font-mono text-[#dc2626]">[ 加载失败: {error} ]</div>
      )}

      <div className="flex gap-2.5 flex-1 min-h-0">
        <DispatchQueue
          tasks={tasks}
          selectedId={selectedId}
          onSelect={setSelectedId}
          isLoading={isLoading}
        />

        <RailwayMap tasks={tasks} selectedId={selectedId} />

        <div className="w-72 shrink-0 flex flex-col gap-0">
          <SubjectSpecsPanel
            specs={specs}
            subjectId={selectedSubjectId}
            isLoading={isLoading}
          />
          <EquipmentPanel equipment={equipment} isLoading={isLoading} />
        </div>
      </div>

      <PatrolSchedule events={schedule} isLoading={isLoading} />

      <VoiceFAB
        open={voiceOpen}
        voiceState={voiceOpen ? "listening" : "idle"}
        onToggle={() => setVoiceOpen((v) => !v)}
      />
      <QuickAnswerBar
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        railSection={selectedTask?.line_direction === "Upbound" ? "上行线" : selectedTask ? "下行线" : null}
        taskId={selectedTask?.related_inspection_id}
      />
    </div>
  );
}
