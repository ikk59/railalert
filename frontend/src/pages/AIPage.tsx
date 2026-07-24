import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import { Shield, Wrench, Radio, Plus, Trash2, Image, X, ChevronDown, ChevronRight, FileDown, CheckSquare, Square } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import StatusLight from "@/components/ui/StatusLight";
import { useChat } from "@/hooks/useChat";
import { exportChatSummary } from "@/services/api";
import type { ChatMessage, CitedKnowledge, ToolCallRecord, ChatRole } from "@/types/railway";

const ROLE_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Shield,
  Wrench,
  Radio,
};

const ROLE_COLORS: Record<string, string> = {
  safety_expert: "#3b82f6",
  maintenance_eng: "#f59e0b",
  dispatch_cmd: "#10b981",
};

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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        code="04 · AI ANALYSIS"
        title="AI 智能对话"
        count={convRoleDef ? convRoleDef.name : activeRoleDef?.name || "NEW CHAT"}
      />

      <div className="grid gap-3 h-[calc(100vh-180px)]" style={{ gridTemplateColumns: "260px 1fr" }}>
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

function ExportDialog({
  conversations,
  roles,
  selectedIds,
  onToggle,
  onGenerate,
  onDownload,
  onClose,
  exportContent,
  exportFilename,
  isExporting,
}: {
  conversations: { id: string; role: string; title: string }[];
  roles: ChatRole[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onGenerate: () => void;
  onDownload: () => void;
  onClose: () => void;
  exportContent: string | null;
  exportFilename: string;
  isExporting: boolean;
}) {
  const getRoleName = (roleKey: string) => roles.find((r) => r.key === roleKey)?.name || roleKey;
  const getRoleColor = (roleKey: string) => ROLE_COLORS[roleKey] || "#64748b";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="w-[600px] max-h-[80vh] bg-[#1c2d4a] border border-[#2e4470] flex flex-col"
        style={{ borderRadius: 6 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2e4470]">
          <span className="font-mono text-sm text-[#e5e7eb]">导出分析报告</span>
          <button onClick={onClose} className="text-[#64748b] hover:text-[#ef4444]">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {!exportContent ? (
            <>
              <div className="font-mono text-[10px] text-[#64748b] uppercase tracking-wider mb-2">
                选择要汇总的对话
              </div>
              <div className="flex flex-col gap-1">
                {conversations.map((conv) => {
                  const isSelected = selectedIds.has(conv.id);
                  const color = getRoleColor(conv.role);
                  return (
                    <div
                      key={conv.id}
                      onClick={() => onToggle(conv.id)}
                      className={`flex items-center gap-2 px-2 py-2 cursor-pointer transition-colors ${
                        isSelected ? "bg-[#06b6d4]/10 border border-[#06b6d4]/40" : "border border-transparent hover:bg-white/[0.03]"
                      }`}
                      style={{ borderRadius: 3 }}
                    >
                      {isSelected ? (
                        <CheckSquare size={14} className="text-[#06b6d4] flex-shrink-0" />
                      ) : (
                        <Square size={14} className="text-[#64748b] flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-mono text-[11px] text-[#e5e7eb] truncate">{conv.title}</div>
                      </div>
                      <span
                        className="font-mono text-[8px] px-1 py-px flex-shrink-0"
                        style={{ color, background: `${color}15`, borderRadius: 2 }}
                      >
                        {getRoleName(conv.role)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  onClick={onGenerate}
                  disabled={selectedIds.size === 0 || isExporting}
                  className="px-4 py-2 font-mono text-[11px] border border-[#06b6d4] bg-[#06b6d4]/15 text-[#06b6d4] hover:bg-[#06b6d4]/25 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ borderRadius: 3 }}
                >
                  {isExporting ? "生成中..." : `生成报告 (${selectedIds.size})`}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] text-[#64748b] uppercase tracking-wider">报告预览</span>
                <span className="font-mono text-[10px] text-[#64748b]">{exportFilename}</span>
              </div>
              <div className="bg-[#152238] border border-[#2e4470] p-3 overflow-y-auto max-h-[400px] prose-content text-xs text-[#9ca3af] leading-relaxed" style={{ borderRadius: 4 }}>
                <ReactMarkdown>{exportContent}</ReactMarkdown>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={onDownload}
                  className="flex items-center gap-1 px-4 py-2 font-mono text-[11px] border border-[#06b6d4] bg-[#06b6d4]/15 text-[#06b6d4] hover:bg-[#06b6d4]/25 transition-colors"
                  style={{ borderRadius: 3 }}
                >
                  <FileDown size={12} /> 下载 .md
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message, roleName }: { message: ChatMessage; roleName?: string }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] px-3 py-2 text-sm leading-relaxed ${
          isUser
            ? "bg-[#06b6d4]/10 border border-[#06b6d4]/40 text-[#e5e7eb]"
            : "bg-[#1a2f50] border border-[#2e4470] text-[#9ca3af] prose-content"
        }`}
        style={{ borderRadius: 4 }}
      >
        {!isUser && (
          <div className="font-mono text-[10px] text-[#06b6d4] mb-1">
            {roleName || "AI"}
          </div>
        )}
        {message.image_url && (
          <img
            src={`data:image/jpeg;base64,${message.image_url}`}
            alt="uploaded"
            className="mb-2 max-w-[200px] max-h-[150px] object-contain"
            style={{ borderRadius: 2 }}
          />
        )}
        {isUser ? (
          <div>{message.content}</div>
        ) : (
          <ReactMarkdown>{message.content}</ReactMarkdown>
        )}
        {message.tool_calls && message.tool_calls.length > 0 && (
          <ToolCallsDisplay toolCalls={message.tool_calls} />
        )}
        {message.cited_knowledge && message.cited_knowledge.length > 0 && (
          <CitedKnowledgeDisplay items={message.cited_knowledge} />
        )}
        {message.created_at && (
          <div className="font-mono text-[9px] text-[#64748b] mt-1">
            {message.created_at.slice(11, 16)}
          </div>
        )}
      </div>
    </div>
  );
}

function ToolCallsDisplay({ toolCalls }: { toolCalls: ToolCallRecord[] }) {
  const [expanded, setExpanded] = useState(true);
  const [detailIdx, setDetailIdx] = useState<number | null>(0);
  return (
    <div className="mt-2 border-t border-[#2e4470] pt-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 font-mono text-[10px] text-[#f59e0b] hover:text-[#fbbf24]"
      >
        {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        <Wrench size={10} />
        工具调用链 ({toolCalls.length})
      </button>
      {expanded && (
        <div className="relative mt-2 ml-[7px]">
          <div className="absolute left-0 top-1 bottom-1 w-px bg-[#f59e0b]/25" />
          <div className="space-y-1.5">
            {toolCalls.map((tc, i) => (
              <div key={i} className="relative pl-5">
                <span className="absolute left-[-7px] top-[3px] w-[15px] h-[15px] rounded-full bg-[#1a2f50] border border-[#f59e0b]/50 flex items-center justify-center text-[8px] font-bold text-[#f59e0b]">
                  {i + 1}
                </span>
                <button
                  onClick={() => setDetailIdx(detailIdx === i ? null : i)}
                  className="flex items-center gap-1.5 font-mono text-[10px] w-full text-left group"
                >
                  <span className="text-[#f59e0b] group-hover:text-[#fbbf24]">{tc.name}</span>
                  <span className="text-[#64748b] text-[8px] ml-auto shrink-0">
                    {detailIdx === i ? <ChevronDown size={8} /> : <ChevronRight size={8} />}
                  </span>
                </button>
                {detailIdx === i && (
                  <div className="mt-1 bg-[#152238] p-2 font-mono text-[9px]" style={{ borderRadius: 2 }}>
                    <div className="text-[#64748b] mb-1">
                      <span className="text-[#9ca3af]">args: </span>
                      {JSON.stringify(tc.args)}
                    </div>
                    <div className="text-[#9ca3af] whitespace-pre-wrap break-all">
                      <span className="text-[#64748b]">result: </span>
                      {typeof tc.result === "string" ? tc.result.slice(0, 300) : JSON.stringify(tc.result, null, 2).slice(0, 300)}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CitedKnowledgeDisplay({ items }: { items: CitedKnowledge[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="mt-2 border-t border-[#2e4470] pt-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 font-mono text-[10px] text-[#06b6d4] hover:text-[#22d3ee]"
      >
        {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        引用知识 ({items.length})
      </button>
      {expanded && (
        <div className="mt-1 flex flex-col gap-1">
          {items.map((item, i) => (
            <div key={i} className="bg-[#152238] p-1.5 font-mono text-[9px]" style={{ borderRadius: 2 }}>
              <div className="text-[#9ca3af]">{item.text}</div>
              <div className="mt-0.5 text-[#64748b]">
                {item.category} | 相似度: {(item.score * 100).toFixed(0)}% | {item.source}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LoadingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-[#1a2f50] border border-[#2e4470] px-3 py-2" style={{ borderRadius: 4 }}>
        <div className="font-mono text-[10px] text-[#06b6d4] mb-1">AI</div>
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" />
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" style={{ animationDelay: "0.2s" }} />
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" style={{ animationDelay: "0.4s" }} />
        </div>
      </div>
    </div>
  );
}
