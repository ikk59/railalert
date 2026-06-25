import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import StatusLight from "@/components/ui/StatusLight";
import { useEvents } from "@/hooks/useEvents";
import { useAI } from "@/hooks/useAI";
import { LEVEL_COLORS } from "@/types/railway";

export default function AIPage() {
  const { latestEvent } = useEvents();
  const { messages, isLoading, error, sendMessage, quickAnalyze, clearMessages } = useAI(latestEvent);
  const [inputValue, setInputValue] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = async () => {
    if (!inputValue.trim() || isLoading) return;
    await sendMessage(inputValue);
    setInputValue("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div>
      <PageHeader
        code="04 · AI ANALYSIS"
        title="AI 对话分析"
        count={latestEvent ? `DVC: ${latestEvent.device_id}` : "NO DATA"}
      />

      <div className="grid grid-cols-3 gap-3 h-[calc(100vh-180px)]">
        <Panel title="当前告警上下文" code="CONTEXT" className="flex flex-col">
          {latestEvent ? (
            <>
              <div className="flex flex-col gap-2 text-xs">
                <Row k="设备" v={latestEvent.device_name} />
                <Row k="位置" v={latestEvent.install_position} />
                <Row k="异物类型" v={latestEvent.foreign_body_type || "—"} tone="#ef4444" />
                <Row k="异物尺寸" v={latestEvent.foreign_body_size || "—"} tone="#ef4444" />
                <Row k="告警等级" v={latestEvent.alarm_level} tone={LEVEL_COLORS[latestEvent.alarm_level]?.text} />
                <Row k="置信度" v={`${(latestEvent.confidence * 100).toFixed(1)}%`} tone="#06b6d4" />
                <div className="mt-1">
                  <button
                    onClick={quickAnalyze}
                    disabled={isLoading}
                    className="w-full py-2 font-mono text-[11px] uppercase tracking-wider border border-[#06b6d4] bg-[#06b6d4]/10 text-[#06b6d4] hover:bg-[#06b6d4]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? "分析中..." : "▶ 快速评估"}
                  </button>
                </div>
              </div>
              <div className="mt-3 flex-1 overflow-auto">
                <div className="font-mono text-[10px] text-[#64748b] mb-1.5">[ RAW JSON ]</div>
                <pre className="font-mono text-[10px] leading-relaxed text-[#9ca3af] whitespace-pre-wrap">
                  {JSON.stringify(latestEvent, null, 2)}
                </pre>
              </div>
            </>
          ) : (
            <div className="h-full flex items-center justify-center text-[#64748b] text-xs font-mono">
              暂无事件数据
            </div>
          )}
        </Panel>

        <Panel
          title="AI 对话窗口"
          code="CHAT"
          className="col-span-2 flex flex-col"
          right={<StatusLight tone={isLoading ? "amber" : "cyan"} size={7} pulse={isLoading} />}
        >
          <div className="flex-1 flex flex-col gap-3 overflow-auto">
            {messages.length === 0 && (
              <div className="h-full flex items-center justify-center text-[#64748b] text-xs font-mono">
                发送消息或点击快速评估开始 AI 分析
              </div>
            )}
            {messages.map((msg, i) => (
              <Bubble key={i} role={msg.role} content={msg.content} />
            ))}
            {isLoading && <LoadingIndicator />}
            {error && <ErrorBanner message={error} />}
            <div ref={messagesEndRef} />
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-[#2e4470] pt-3">
            <input
              className="flex-1 bg-[#1a2f50] border border-[#2e4470] px-3 py-2 font-mono text-xs text-[#e5e7eb] placeholder:text-[#64748b] focus:border-[#06b6d4] outline-none transition-colors"
              placeholder="输入分析指令…"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
            />
            <button
              onClick={handleSubmit}
              disabled={isLoading || !inputValue.trim()}
              className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider border border-[#06b6d4] bg-[#06b6d4]/15 text-[#06b6d4] hover:bg-[#06b6d4]/25 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              发送 ›
            </button>
            {messages.length > 0 && (
              <button
                onClick={clearMessages}
                disabled={isLoading}
                className="px-3 py-2 font-mono text-[11px] uppercase tracking-wider border border-[#2e4470] text-[#64748b] hover:border-[#ef4444] hover:text-[#ef4444] transition-colors disabled:opacity-50"
              >
                清空
              </button>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[#64748b]">{k}</span>
      <span className="font-mono" style={{ color: tone ?? "#e5e7eb" }}>{v}</span>
    </div>
  );
}

function Bubble({ role, content }: { role: "user" | "assistant"; content: string }) {
  const isUser = role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[78%] px-3 py-2 text-sm leading-relaxed ${
          isUser
            ? "bg-[#06b6d4]/10 border border-[#06b6d4]/40 text-[#e5e7eb]"
            : "bg-[#1a2f50] border border-[#2e4470] text-[#9ca3af] prose-content"
        }`}
        style={{ borderRadius: 4 }}
      >
        {!isUser && <div className="font-mono text-[10px] text-[#06b6d4] mb-1">AI ›</div>}
        {isUser ? (
          <div>{content}</div>
        ) : (
          <ReactMarkdown>{content}</ReactMarkdown>
        )}
      </div>
    </div>
  );
}

function LoadingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-[#1a2f50] border border-[#2e4470] px-3 py-2" style={{ borderRadius: 4 }}>
        <div className="font-mono text-[10px] text-[#06b6d4] mb-1">AI ›</div>
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" />
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" style={{ animationDelay: "0.2s" }} />
          <span className="w-1.5 h-1.5 bg-[#06b6d4] rounded-full animate-pulse" style={{ animationDelay: "0.4s" }} />
        </div>
      </div>
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="bg-[#ef4444]/10 border border-[#ef4444]/40 px-3 py-2 text-[#ef4444] text-xs font-mono" style={{ borderRadius: 4 }}>
      ⚠ {message}
    </div>
  );
}
