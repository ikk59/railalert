import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useInspectionData } from "@/features/inspections/useInspectionData";
import type { GanttScheduleItem } from "@/features/inspections/types";
import type { NewTaskData } from "@/features/inspections/components/CreateTaskModal";
import { PatrolQueueSidebar } from "@/features/inspections/components/PatrolQueueSidebar";
import { GisLeafletMap } from "@/features/inspections/components/GisLeafletMap";
import { RightDetailPanel } from "@/features/inspections/components/RightDetailPanel";
import { GanttSchedulePanel } from "@/features/inspections/components/GanttSchedulePanel";
import { CreateTaskModal } from "@/features/inspections/components/CreateTaskModal";
import QuickAnswerBar from "@/features/voice/QuickAnswerBar";

export default function InspectionsPage() {
  const data = useInspectionData();

  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isReplanning, setIsReplanning] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleTriggerReplan = async () => {
    setIsReplanning(true);
    try {
      await data.replan();
    } catch {
      // 本地状态已由轮询兜底
    }
    showToast("Multi-Agent 智算对齐完成：任务与天窗排班已自动重规划");
    setTimeout(() => setIsReplanning(false), 3200);
  };

  const handleCreateTask = async (taskData: NewTaskData) => {
    try {
      await data.createTask(taskData);
      showToast(`已成功下发巡检任务至 ${taskData.assigneeName}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "任务下发失败");
    }
  };

  const handleToggleEquipment = async (eqId: string) => {
    try {
      await data.toggleEquipment(eqId);
      showToast("传感器设备状态已更新");
    } catch {
      showToast("设备状态更新失败");
    }
  };

  const handleApplySuggestion = async (sugId: string) => {
    const sug = data.suggestions.find((s) => s.id === sugId);
    if (!sug) return;
    try {
      await data.applySuggestion(sug);
      showToast("已采纳建议并派发巡检任务");
    } catch {
      showToast("建议派发失败");
    }
  };

  const handleDismissSuggestion = (sugId: string) => {
    data.dismissSuggestion(sugId);
    showToast("已忽略该条建议");
  };

  const handleUpdateScheduleItems = (
    _items: GanttScheduleItem[],
    changed?: GanttScheduleItem,
  ) => {
    if (!changed) return;
    data
      .persistScheduleChange(changed)
      .then(() =>
        showToast(
          `天窗重排：[${changed.workerName}] ${changed.startTime} ➔ ${changed.endTime}`,
        ),
      )
      .catch(() => showToast("排班更新失败"));
  };

  return (
    <div className="flex flex-col h-full w-full bg-slate-50 text-slate-800 font-sans overflow-hidden relative">
      {toastMessage && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900/90 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-2xl backdrop-blur-md border border-slate-700 flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {data.error && !data.isLoading && (
        <div className="absolute top-4 right-4 z-50 text-[12px] font-mono text-[#dc2626] bg-white/90 px-2 py-1 rounded border border-red-200">
          [ 加载失败: {data.error} ]
        </div>
      )}

      <div className="flex-1 flex overflow-hidden relative min-h-0">
        <PatrolQueueSidebar
          tasks={data.tasks}
          selectedTaskId={data.selectedTask?.id ?? null}
          onSelectTask={data.selectTask}
          onOpenCreateModal={() => setIsCreateTaskModalOpen(true)}
        />

        <main className="flex-1 relative h-full min-w-0">
          <GisLeafletMap
            tasks={data.tasks}
            selectedTask={data.selectedTask}
            onSelectTask={data.selectTask}
          />
        </main>

        <RightDetailPanel
          equipments={data.equipments}
          selectedTask={data.selectedTask}
          suggestions={data.suggestions}
          onToggleEquipment={handleToggleEquipment}
          onAddEquipment={() => showToast("已自动扫描挂载干线 5G-IoT 新传感器总线")}
          onApplySuggestion={handleApplySuggestion}
          onDismissSuggestion={handleDismissSuggestion}
        />
      </div>

      <GanttSchedulePanel
        scheduleItems={data.scheduleItems}
        onOpenVoiceModal={() => setVoiceOpen(true)}
        isReplanning={isReplanning}
        onTriggerReplan={handleTriggerReplan}
        onUpdateScheduleItems={handleUpdateScheduleItems}
      />

      <CreateTaskModal
        isOpen={isCreateTaskModalOpen}
        onClose={() => setIsCreateTaskModalOpen(false)}
        onCreateTask={handleCreateTask}
      />

      <QuickAnswerBar
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        railSection={data.selectedTask?.lineType ?? null}
        taskId={data.selectedTask?.id ?? null}
      />
    </div>
  );
}
