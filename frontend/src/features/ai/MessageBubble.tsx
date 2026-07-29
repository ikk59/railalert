import { useState, useRef } from "react";
import ReactMarkdown from "react-markdown";
import { Volume2, VolumeX } from "lucide-react";
import type { ChatMessage } from "@/types/railway";
import { getVoiceMessageAudio } from "@/services/api";
import ToolCallsDisplay from "./ToolCallsDisplay";
import CitedKnowledgeDisplay from "./CitedKnowledgeDisplay";

interface Props {
  message: ChatMessage;
  roleName?: string;
}

export default function MessageBubble({ message, roleName }: Props) {
  const isUser = message.role === "user";
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handlePlayAudio = async () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    try {
      const data = await getVoiceMessageAudio(message.id);
      if (data.audio_base64) {
        const audioSrc = `data:audio/${data.audio_format || "mp3"};base64,${data.audio_base64}`;
        const audio = new Audio(audioSrc);
        audioRef.current = audio;
        audio.onended = () => setIsPlaying(false);
        audio.onerror = () => setIsPlaying(false);
        setIsPlaying(true);
        audio.play();
      }
    } catch (err) {
      console.error("Failed to play audio:", err);
    }
  };

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] px-3 py-2 text-sm leading-relaxed ${
          isUser
            ? "bg-[#0066ff]/10 border border-[#0066ff]/40 text-[#0f172a]"
            : "bg-[#f8fafc] border border-[#e2e8f0] text-[#475569] prose-content"
        }`}
        style={{ borderRadius: 4 }}
      >
        {!isUser && (
          <div className="font-mono text-[13px] text-[#0066ff] mb-1">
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
        {!isUser && message.audio_format && (
          <div className="flex items-center gap-2 my-1">
            <button
              onClick={handlePlayAudio}
              className={`flex items-center gap-1 px-2 py-1 font-mono text-[11px] transition-colors ${
                isPlaying
                  ? "bg-[#0066ff]/20 text-[#0066ff] border border-[#0066ff]/40"
                  : "text-[#64748b] hover:text-[#0066ff] border border-[#e2e8f0] hover:border-[#0066ff]/40"
              }`}
              style={{ borderRadius: 3 }}
            >
              {isPlaying ? <VolumeX size={12} /> : <Volume2 size={12} />}
              {isPlaying ? "停止" : "播放语音"}
            </button>
          </div>
        )}
        {message.created_at && (
          <div className="font-mono text-[13px] text-[#64748b] mt-1">
            {message.created_at.slice(11, 16)}
          </div>
        )}
      </div>
    </div>
  );
}
