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
import DigitalHumanLauncher from "@/features/voice/DigitalHumanLauncher";
import DigitalHumanOverlay from "@/features/voice/DigitalHumanOverlay";
import { createConversation } from "@/services/api";

export default function InspectionsPage() {
  const data = useInspectionData();

  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [voiceConvId, setVoiceConvId] = useState<string | null>(null);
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

  const handleApplySuggestion = async (sugId: string) => {
    const sug = data.suggestions.find((s) => s.id === sugId);
    if (!sug) return;
    setIsReplanning(true);
    try {
      await data.applySuggestion(sug);
      await data.replan();
      showToast("已采纳建议并派发巡检任务，天窗排班已自动重规划");
    } catch {
      showToast("建议派发失败");
    }
    setTimeout(() => setIsReplanning(false), 3200);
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

  const handleOpenVoiceOverlay = async () => {
    if (!voiceConvId) {
      try {
        const conv = await createConversation("safety_expert", "巡检语音助手");
        setVoiceConvId(conv.id);
      } catch {
        // fallback: create with empty title
        try {
          const conv = await createConversation("safety_expert");
          setVoiceConvId(conv.id);
        } catch {
          showToast("语音会话创建失败");
          return;
        }
      }
    }
    setIsOverlayOpen(true);
  };

  const handleCloseVoiceOverlay = () => {
    setIsOverlayOpen(false);
  };

  return (
    <div className="flex flex-col h-[calc(100%-2rem)] w-full bg-slate-50 text-slate-800 font-sans overflow-hidden relative">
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
          suggestions={data.suggestions}
          onApplySuggestion={handleApplySuggestion}
          onDismissSuggestion={handleDismissSuggestion}
        />
      </div>

      <GanttSchedulePanel
        scheduleItems={data.scheduleItems}
        isReplanning={isReplanning}
        onTriggerReplan={handleTriggerReplan}
        onUpdateScheduleItems={handleUpdateScheduleItems}
      />

      <CreateTaskModal
        isOpen={isCreateTaskModalOpen}
        onClose={() => setIsCreateTaskModalOpen(false)}
        onCreateTask={handleCreateTask}
      />

      <DigitalHumanLauncher onOpen={handleOpenVoiceOverlay} />

      {isOverlayOpen && (
        <DigitalHumanOverlay
          isOpen={isOverlayOpen}
          onClose={handleCloseVoiceOverlay}
          voiceState="idle"
          conversationId={voiceConvId}
          role="safety_expert"
        />
      )}
    </div>
  );
}
