import { useState, useRef, useEffect } from "react";
import { Shield, Plus, Trash2, Image, X, FileDown, ChevronUp, ChevronDown } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import StatusLight from "@/components/ui/StatusLight";
import { useChat } from "@/hooks/useChat";
import { useEvents } from "@/hooks/useEvents";
import { exportChatSummary, getAgentStats } from "@/services/api";
import { ROLE_ICONS, ROLE_COLORS } from "@/features/ai/constants";
import { AGENT_DEFS } from "@/features/agents/constants";
import type { AgentStats } from "@/types/railway";
import ExportDialog from "@/features/ai/ExportDialog";
import MessageBubble from "@/features/ai/MessageBubble";
import LoadingIndicator from "@/features/ai/LoadingIndicator";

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

  const [inputValue, setInputValue] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [selectedConvIds, setSelectedConvIds] = useState<Set<string>>(new Set());
  const [exportContent, setExportContent] = useState<string | null>(null);
  const [exportFilename, setExportFilename] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [overviewCollapsed, setOverviewCollapsed] = useState(false);
  const [agentStats, setAgentStats] = useState<AgentStats | null>(null);
  const { events } = useEvents();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getAgentStats().then(setAgentStats).catch(() => {});
  }, []);

  const recentAlerts = events.slice(0, 3);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = async () => {
    if ((!inputValue.trim() && !imagePreview) || isLoading) return;
    await sendMessage(inputValue, imagePreview || undefined);
    setInputValue("");
    setImagePreview(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      setImagePreview(base64);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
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
    <div>
      <PageHeader
        code="04 · ORCHESTRATOR"
        title="智能体协同中心"
        count={convRoleDef ? convRoleDef.name : activeRoleDef?.name || "NEW CHAT"}
      />

      <AgentOverviewPanel
        collapsed={overviewCollapsed}
        onToggle={() => setOverviewCollapsed(!overviewCollapsed)}
        agentStats={agentStats}
        recentAlerts={recentAlerts}
      />

      <div className="grid gap-3 h-[calc(100vh-320px)]" style={{ gridTemplateColumns: "260px 1fr" }}>
        <Panel title="对话" code="CHAT" className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[10px] text-[#64748b] uppercase tracking-wider">对话历史</span>
            <button
              onClick={newConversation}
              className="flex items-center gap-1 px-1.5 py-0.5 font-mono text-[9px] border border-[#2e4470] text-[#9ca3af] hover:border-[#06b6d4] hover:text-[#06b6d4] transition-colors"
              style={{ borderRadius: 2 }}
            >
              <Plus size={10} /> 新对话
            </button>
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col gap-1">
            {conversations.map((conv) => {
              const RoleIcon = ROLE_ICONS[roles.find((r) => r.key === conv.role)?.icon || "Shield"] || Shield;
              const roleColor = ROLE_COLORS[conv.role] || "#64748b";
              const roleName = roles.find((r) => r.key === conv.role)?.name || conv.role;
              return (
                <div
                  key={conv.id}
                  onClick={() => selectConversation(conv.id)}
                  className={`group flex items-center gap-2 px-2 py-2 cursor-pointer transition-colors ${
                    activeConvId === conv.id
                      ? "bg-[#06b6d4]/10 border border-[#06b6d4]/40"
                      : "hover:bg-white/[0.03] border border-transparent"
                  }`}
                  style={{ borderRadius: 3 }}
                >
                  <div className="flex-shrink-0">
                    <div
                      className="w-6 h-6 flex items-center justify-center"
                      style={{ borderRadius: 3, background: `${roleColor}20`, border: `1px solid ${roleColor}40` }}
                    >
                      <RoleIcon size={12} className="" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[10px] text-[#e5e7eb] truncate">{conv.title}</div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span
                        className="font-mono text-[8px] px-1 py-px"
                        style={{ color: roleColor, background: `${roleColor}15`, borderRadius: 2 }}
                      >
                        {roleName}
                      </span>
                      <span className="text-[8px] text-[#64748b]">
                        {conv.created_at?.slice(5, 16).replace("T", " ")}
                        {conv.updated_at && conv.updated_at !== conv.created_at
                          ? ` · ${conv.updated_at.slice(5, 16).replace("T", " ")}`
                          : ""}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteConversation(conv.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 text-[#64748b] hover:text-[#ef4444] transition-all"
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              );
            })}
            {conversations.length === 0 && (
              <div className="text-[10px] text-[#64748b] text-center py-4 font-mono">
                [ 点击"新对话"开始 ]
              </div>
            )}
          </div>

          <div className="mt-2 pt-2 border-t border-[#2e4470]">
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono text-[9px] text-[#64748b] uppercase tracking-wider">新对话角色</span>
              <button
                onClick={openExportDialog}
                disabled={conversations.length === 0}
                className="flex items-center gap-1 px-1.5 py-0.5 font-mono text-[9px] border border-[#2e4470] text-[#9ca3af] hover:border-[#06b6d4] hover:text-[#06b6d4] transition-colors disabled:opacity-30"
                style={{ borderRadius: 2 }}
              >
                <FileDown size={10} /> 导出报告
              </button>
            </div>
            <div className="flex gap-1">
              {roles.map((role) => {
                const Icon = ROLE_ICONS[role.icon] || Shield;
                const isActive = activeRole === role.key;
                const color = ROLE_COLORS[role.key] || "#64748b";
                return (
                  <button
                    key={role.key}
                    onClick={() => selectRole(role.key)}
                    title={role.name}
                    className={`flex-1 flex items-center justify-center gap-1 px-1 py-1.5 font-mono text-[9px] transition-colors ${
                      isActive ? "text-[#e5e7eb]" : "text-[#64748b] hover:text-[#9ca3af]"
                    }`}
                    style={{
                      borderRadius: 3,
                      background: isActive ? `${color}20` : "transparent",
                      border: `1px solid ${isActive ? `${color}60` : "#2e4470"}`,
                    }}
                  >
                    <Icon size={11} />
                    <span className="truncate">{role.name.slice(0, 4)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Panel>

        <Panel
          title={convRoleDef?.name || activeRoleDef?.name || "AI 对话"}
          code="CHAT"
          className="flex flex-col overflow-hidden"
          right={<StatusLight tone={isLoading ? "amber" : "cyan"} size={7} pulse={isLoading} />}
        >
          <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
            {messages.length === 0 && !isLoading && (
              <div className="h-full flex items-center justify-center text-[#64748b] text-xs font-mono">
                {convRoleDef
                  ? `以${convRoleDef.name}身份开始对话`
                  : activeRoleDef
                    ? `以${activeRoleDef.name}身份开始对话`
                    : "选择一个角色开始对话"}
              </div>
            )}
            {messages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} roleName={convRoleDef?.name || activeRoleDef?.name} />
            ))}
            {isLoading && <LoadingIndicator />}
            {error && (
              <div className="bg-[#ef4444]/10 border border-[#ef4444]/40 px-3 py-2 text-[#ef4444] text-xs font-mono" style={{ borderRadius: 4 }}>
                {error}
                <button onClick={clearError} className="ml-2 underline">关闭</button>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {imagePreview && (
            <div className="mt-2 flex items-center gap-2 border border-[#2e4470] p-2" style={{ borderRadius: 4 }}>
              <img
                src={`data:image/jpeg;base64,${imagePreview}`}
                alt="preview"
                className="w-16 h-16 object-contain bg-[#152238]"
                style={{ borderRadius: 2 }}
              />
              <span className="flex-1 font-mono text-[10px] text-[#64748b]">图片已附加</span>
              <button onClick={() => setImagePreview(null)} className="text-[#64748b] hover:text-[#ef4444]">
                <X size={14} />
              </button>
            </div>
          )}

          <div className="mt-3 flex items-center gap-2 border-t border-[#2e4470] pt-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-2 text-[#64748b] hover:text-[#06b6d4] transition-colors"
              title="上传图片"
            >
              <Image size={16} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <input
              className="flex-1 bg-[#1a2f50] border border-[#2e4470] px-3 py-2 font-mono text-xs text-[#e5e7eb] placeholder:text-[#64748b] focus:border-[#06b6d4] outline-none transition-colors"
              placeholder="输入消息…"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
            />
            <button
              onClick={handleSubmit}
              disabled={isLoading || (!inputValue.trim() && !imagePreview)}
              className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider border border-[#06b6d4] bg-[#06b6d4]/15 text-[#06b6d4] hover:bg-[#06b6d4]/25 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              发送
            </button>
          </div>
        </Panel>
      </div>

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

function AgentOverviewPanel({
  collapsed,
  onToggle,
  agentStats,
  recentAlerts,
}: {
  collapsed: boolean;
  onToggle: () => void;
  agentStats: AgentStats | null;
  recentAlerts: { alarm_id: string; sub_decisions?: { agent_id: string; duration_ms: number }[] }[];
}) {
  const byAgent = agentStats?.by_agent ?? {};

  return (
    <div className="mb-3 border border-[#2e4470] bg-[#1a2f50]/40" style={{ borderRadius: 4 }}>
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3 py-2 hover:bg-white/[0.02] transition-colors"
      >
        <span className="flex items-center gap-2 font-mono text-[11px] tracking-wider text-[#06b6d4] uppercase">
          Agent 编排概览
        </span>
        <span className="flex items-center gap-1 font-mono text-[10px] text-[#64748b]">
          {collapsed ? "展开" : "折叠"}
          {collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </span>
      </button>

      {!collapsed && (
        <div className="px-3 pb-3">
          <div className="grid grid-cols-4 gap-2 mb-3">
            {AGENT_DEFS.map((agent) => (
              <div
                key={agent.id}
                className="flex items-center gap-2 border border-[#2e4470] px-2.5 py-2"
                style={{ borderRadius: 3, borderColor: `${agent.color}40` }}
              >
                <div
                  className="w-6 h-6 flex items-center justify-center shrink-0"
                  style={{ borderRadius: 3, background: `${agent.color}20`, border: `1px solid ${agent.color}40` }}
                >
                  {agent.icon}
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-mono text-[10px] text-[#e5e7eb] truncate">{agent.name}</span>
                  <span className="font-mono text-[10px]" style={{ color: agent.color }}>
                    今日 {byAgent[agent.id] ?? 0} 次
                  </span>
                </div>
              </div>
            ))}
          </div>

          {recentAlerts.length > 0 && (
            <div>
              <div className="font-mono text-[10px] text-[#64748b] uppercase tracking-wider mb-1.5">最近协作记录</div>
              <div className="flex flex-col gap-1">
                {recentAlerts.map((alert) => (
                  <div
                    key={alert.alarm_id}
                    className="flex items-center justify-between border border-[#2e4470] px-2 py-1.5"
                    style={{ borderRadius: 2 }}
                  >
                    <span className="font-mono text-[10px] text-[#9ca3af]">{alert.alarm_id}</span>
                    <span className="flex items-center gap-1">
                      {AGENT_DEFS.map((agent) => {
                        const sd = alert.sub_decisions?.find((s) => s.agent_id === agent.id);
                        return (
                          <span
                            key={agent.id}
                            className="font-mono text-[9px] px-1 py-px"
                            style={{
                              color: sd ? agent.color : "#64748b",
                              background: sd ? `${agent.color}15` : "transparent",
                              borderRadius: 2,
                            }}
                            title={`${agent.name}: ${sd ? `${sd.duration_ms}ms` : "未处理"}`}
                          >
                            {sd ? `${sd.duration_ms}ms` : "—"}
                          </span>
                        );
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
