import ReactMarkdown from "react-markdown";
import type { ChatMessage } from "@/types/railway";
import ToolCallsDisplay from "./ToolCallsDisplay";
import CitedKnowledgeDisplay from "./CitedKnowledgeDisplay";

interface Props {
  message: ChatMessage;
  roleName?: string;
}

export default function MessageBubble({ message, roleName }: Props) {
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
