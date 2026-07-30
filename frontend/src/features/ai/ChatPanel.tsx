import { useState, useRef, useEffect } from "react";
import {
  Plus,
  Download,
  Mic,
  Send,
  Image as ImageIcon,
  MessageSquare,
  Trash2,
} from "lucide-react";
import type { ChatRole, Conversation, ChatMessage } from "@/types/railway";
import { ROLE_COLORS } from "./constants";
import MessageBubble from "./MessageBubble";
import LoadingIndicator from "./LoadingIndicator";

interface ChatPanelProps {
  conversations: Conversation[];
  activeConvId: string | null;
  messages: ChatMessage[];
  roles: ChatRole[];
  activeRole: string;
  isLoading: boolean;
  error: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  onSendMessage: (text: string, imageUrl?: string) => void;
  onSelectRole: (role: string) => void;
  onOpenExport: () => void;
  onClearError: () => void;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function ChatPanel({
  conversations,
  activeConvId,
  messages,
  roles,
  activeRole,
  isLoading,
  error,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onSendMessage,
  onSelectRole,
  onOpenExport,
  onClearError,
}: ChatPanelProps) {
  const [inputText, setInputText] = useState("");
  const [isSTTActive, setIsSTTActive] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const recognitionRef = useRef<{ start: () => void; stop: () => void; abort: () => void } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const getRoleColor = (roleKey: string) => ROLE_COLORS[roleKey] || "#64748b";
  const getRoleName = (roleKey: string) => roles.find((r) => r.key === roleKey)?.name || roleKey;

  const toggleSTT = () => {
    if (isSTTActive) {
      recognitionRef.current?.stop();
      setIsSTTActive(false);
      return;
    }
    type STTCtor = new () => {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((event: unknown) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
      abort: () => void;
    };
    const Ctor =
      ((window as unknown as Record<string, unknown>).SpeechRecognition as STTCtor | undefined) ??
      ((window as unknown as Record<string, unknown>).webkitSpeechRecognition as STTCtor | undefined);
    if (!Ctor) return;
    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "zh-CN";
      recognition.onresult = ((event: { resultIndex: number; results: { length: number; [key: number]: { 0: { transcript: string } } } }) => {
        let text = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          text += event.results[i][0].transcript;
        }
        if (text) setInputText((prev) => (prev ? `${prev} ${text}` : text));
      }) as (event: unknown) => void;
      recognition.onend = () => setIsSTTActive(false);
      recognitionRef.current = recognition;
      recognition.start();
      setIsSTTActive(true);
    } catch {
      setIsSTTActive(false);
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

  const handleSend = () => {
    if (!inputText.trim() || isLoading) return;
    onSendMessage(inputText, imagePreview || undefined);
    setInputText("");
    setImagePreview(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const activeRoleDef = roles.find((r) => r.key === activeRole);

  return (
    <div className="flex h-full w-full overflow-hidden border-t border-[#e2e8f0] bg-[#f0f4f8]">
      {/* Left Sidebar */}
      <div className="flex w-64 shrink-0 flex-col border-r border-[#e2e8f0] bg-white">
        <div className="flex items-center justify-between border-b border-[#e2e8f0] p-3 text-xs font-semibold text-[#0f172a]">
          <span className="flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5 text-[#0066ff]" />
            对话历史
          </span>
          <button
            onClick={onNewConversation}
            className="flex items-center gap-1 rounded border border-[#e2e8f0] px-2 py-1 text-[11px] font-medium text-[#475569] transition-colors hover:border-[#0066ff] hover:text-[#0066ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            新对话
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {conversations.length === 0 && (
            <p className="py-6 text-center font-mono text-[11px] text-[#94a3b8]">暂无对话记录</p>
          )}
          {conversations.map((conv) => {
            const isActive = conv.id === activeConvId;
            const color = getRoleColor(conv.role);
            return (
              <div
                key={conv.id}
                onClick={() => onSelectConversation(conv.id)}
                className={`group flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-xs transition-all ${
                  isActive
                    ? "border-[#0066ff]/40 bg-[#0066ff]/5 text-[#0f172a] shadow-xs"
                    : "border-[#e2e8f0] bg-white text-[#475569] hover:border-[#94a3b8]"
                }`}
              >
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white"
                  style={{ backgroundColor: color }}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{getRoleName(conv.role)}</div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-[#94a3b8]">
                    {formatDate(conv.updated_at)}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteConversation(conv.id);
                  }}
                  className="shrink-0 rounded p-1 text-[#94a3b8] opacity-0 transition-all hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="space-y-2 border-t border-[#e2e8f0] bg-[#f8fafc] p-2.5">
          <div className="font-mono text-[10px] text-[#64748b]">对话角色</div>
          <div className="grid grid-cols-3 gap-1">
            {roles.map((r) => (
              <button
                key={r.key}
                onClick={() => onSelectRole(r.key)}
                className={`flex items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                  activeRole === r.key
                    ? "border-[#0066ff] bg-[#0066ff] font-bold text-white"
                    : "border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f1f5f9]"
                }`}
              >
                <span>{r.name.slice(0, 4)}</span>
              </button>
            ))}
          </div>
          <button
            onClick={onOpenExport}
            className="flex w-full items-center justify-center gap-1 rounded border border-[#e2e8f0] bg-white py-1.5 text-[11px] font-medium text-[#475569] shadow-xs transition-colors hover:bg-[#f1f5f9]"
          >
            <Download className="h-3.5 w-3.5 text-[#0066ff]" />
            导出报告
          </button>
        </div>
      </div>

      {/* Right: Messages + Input */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-white px-4 py-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#0f172a]">
            <span className="font-mono text-[#0066ff]">+</span>
            <span>{activeRoleDef?.name || "NEW CHAT"} [CHAT]</span>
          </div>
          <div className="h-2 w-2 rounded-full bg-[#0066ff]" />
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && !isLoading && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-[#94a3b8]">
              <MessageSquare className="h-10 w-10 opacity-30" />
              <p className="font-mono text-xs">
                {activeRoleDef ? `以 ${activeRoleDef.name} 身份开始对话` : "选择一个角色开始对话"}
              </p>
            </div>
          )}
          {messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} roleName={activeRoleDef?.name} />
          ))}
          {isLoading && <LoadingIndicator />}
          {error && (
            <div className="rounded border border-[#dc2626]/40 bg-[#dc2626]/10 px-3 py-2 font-mono text-xs text-[#dc2626]">
              {error}
              <button onClick={onClearError} className="ml-2 underline">
                关闭
              </button>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {imagePreview && (
          <div className="flex items-center gap-2 border border-[#e2e8f0] p-2">
            <img
              src={`data:image/jpeg;base64,${imagePreview}`}
              alt="preview"
              className="h-16 w-16 bg-[#e2e8f0] object-contain"
            />
            <span className="flex-1 font-mono text-[13px] text-[#64748b]">图片已附加</span>
            <button onClick={() => setImagePreview(null)} className="text-[#64748b] hover:text-[#dc2626]">
              <span className="text-xs">移除</span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 border-t border-[#e2e8f0] bg-white p-2.5">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-[#64748b] transition-colors hover:text-[#0066ff]"
            title="上传图片"
          >
            <ImageIcon className="h-4 w-4" />
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />

          <button
            onClick={toggleSTT}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium shadow-xs transition-all ${
              isSTTActive
                ? "animate-pulse border-rose-200 bg-rose-50 text-rose-700 ring-2 ring-rose-200"
                : "border-[#e2e8f0] bg-[#f8fafc] text-[#475569] hover:bg-[#f1f5f9]"
            }`}
            title={isSTTActive ? "点击停止语音转文字" : "点击开启语音识别"}
          >
            <Mic className={`h-3.5 w-3.5 ${isSTTActive ? "animate-bounce text-rose-600" : "text-[#64748b]"}`} />
            <span>{isSTTActive ? "倾听中..." : "语音"}</span>
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isSTTActive ? "请说话，文字将自动填入..." : "输入指令或消息..."}
            className="flex-1 rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs text-[#0f172a] placeholder-[#94a3b8] transition-all focus:border-[#0066ff] focus:outline-none focus:ring-1 focus:ring-[#0066ff]/30"
          />

          <button
            onClick={handleSend}
            disabled={!inputText.trim() || isLoading}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[#0066ff] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#0052cc] disabled:opacity-40"
          >
            <span>发送</span>
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
