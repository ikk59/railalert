import { useState, useEffect } from "react";
import PageHeader from "@/components/ui/PageHeader";
import { useChat } from "@/hooks/useChat";
import { useEvents } from "@/hooks/useEvents";
import { exportChatSummary, getAgentStats, getAgentMetrics } from "@/services/api";
import type { AgentStats, AgentMetric, RailwayEvent } from "@/types/railway";
import AgentHeaderCards from "@/features/ai/AgentHeaderCards";
import CollaborationList from "@/features/ai/CollaborationList";
import ChatPanel from "@/features/ai/ChatPanel";
import ExportDialog from "@/features/ai/ExportDialog";
import DigitalHumanLauncher from "@/features/voice/DigitalHumanLauncher";
import DigitalHumanOverlay from "@/features/voice/DigitalHumanOverlay";

export default function AIPage() {
  const {
    roles,
    activeRole,
    conversations,
    activeConvId,
    activeConversation,
    messages,
    isLoading,
    error,
    selectRole,
    selectConversation,
    newConversation,
    deleteConversation,
    sendMessage,
    refreshConversations,
    clearError,
  } = useChat();

  const { events } = useEvents();

  const [agentStats, setAgentStats] = useState<AgentStats | null>(null);
  const [agentMetrics, setAgentMetrics] = useState<AgentMetric[]>([]);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [selectedConvIds, setSelectedConvIds] = useState<Set<string>>(new Set());
  const [exportContent, setExportContent] = useState<string | null>(null);
  const [exportFilename, setExportFilename] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);

  useEffect(() => {
    getAgentStats().then(setAgentStats).catch(() => {});
    getAgentMetrics().then((r) => setAgentMetrics(r.metrics)).catch(() => {});
  }, []);

  const handleTriggerQuickPrompt = (prompt: string) => {
    sendMessage(prompt);
  };

  const handleAnalyzeEvent = (evt: RailwayEvent) => {
    const desc = evt.foreign_body_type || evt.detect_event;
    const prompt = `请分析告警 ${evt.alarm_id}：${desc}，位置 ${evt.install_position} · ${evt.rail_section}，等级 ${evt.alarm_level}`;
    sendMessage(prompt);
  };

  const openExportDialog = () => {
    const ids = new Set<string>();
    if (activeConvId) ids.add(activeConvId);
    setSelectedConvIds(ids);
    setExportContent(null);
    setShowExportDialog(true);
  };

  const toggleConvSelection = (id: string) => {
    setSelectedConvIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleGenerateExport = async () => {
    if (selectedConvIds.size === 0) return;
    setIsExporting(true);
    try {
      const result = await exportChatSummary(Array.from(selectedConvIds));
      setExportContent(result.content);
      setExportFilename(result.filename);
      await refreshConversations();
    } catch (err) {
      setExportContent(`错误: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadExport = () => {
    if (!exportContent) return;
    const blob = new Blob([exportContent], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeRoleDef = roles.find((r) => r.key === activeRole);
  const convRoleDef = activeConversation ? roles.find((r) => r.key === activeConversation.role) : null;

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <PageHeader
        code="04 · ORCHESTRATOR"
        title="智能体协同中心"
        count={convRoleDef ? convRoleDef.name : activeRoleDef?.name || "NEW CHAT"}
      />

      <AgentHeaderCards agentStats={agentStats} agentMetrics={agentMetrics} onTriggerQuickPrompt={handleTriggerQuickPrompt} />

      <CollaborationList events={events} onAnalyzeEvent={handleAnalyzeEvent} />

      <div className="min-h-0 flex-1">
        <ChatPanel
          conversations={conversations}
          activeConvId={activeConvId}
          messages={messages}
          roles={roles}
          activeRole={activeRole}
          isLoading={isLoading}
          error={error}
          onSelectConversation={selectConversation}
          onNewConversation={newConversation}
          onDeleteConversation={deleteConversation}
          onSendMessage={sendMessage}
          onSelectRole={selectRole}
          onOpenExport={openExportDialog}
          onClearError={clearError}
        />
      </div>

      <DigitalHumanLauncher onOpen={() => setIsOverlayOpen(true)} />

      {isOverlayOpen && (
        <DigitalHumanOverlay
          isOpen={isOverlayOpen}
          onClose={() => setIsOverlayOpen(false)}
          voiceState="idle"
          conversationId={activeConvId}
          role={activeRole}
        />
      )}

      {showExportDialog && (
        <ExportDialog
          conversations={conversations}
          roles={roles}
          selectedIds={selectedConvIds}
          onToggle={toggleConvSelection}
          onGenerate={handleGenerateExport}
          onDownload={handleDownloadExport}
          onClose={() => setShowExportDialog(false)}
          exportContent={exportContent}
          exportFilename={exportFilename}
          isExporting={isExporting}
        />
      )}
    </div>
  );
}
