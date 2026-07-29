import { useEffect } from "react";
import { Mic, MicOff, Send, Volume2 } from "lucide-react";
import { useVoice } from "@/hooks/useVoice";
import type { VoiceState } from "@/types/railway";

interface Props {
  onSend: (text: string) => void;
  disabled?: boolean;
  onStateChange?: (state: VoiceState) => void;
}

export default function VoiceInputBar({ onSend, disabled = false, onStateChange }: Props) {
  const { state, transcript, interimTranscript, isSupported, startListening, stopListening, reset } = useVoice({
    onResult: (text) => {
      if (text.trim()) {
        onSend(text.trim());
        reset();
      }
    },
  });

  useEffect(() => {
    if (onStateChange) {
      onStateChange(state);
    }
  }, [state, onStateChange]);

  if (!isSupported) {
    return (
      <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-[#f8fafc] border border-[#e2e8f0] font-mono text-xs text-[#64748b]">
        <MicOff size={14} />
        <span>浏览器不支持语音识别，请使用 Chrome 或 Edge</span>
      </div>
    );
  }

  const displayText = transcript || interimTranscript;
  const isListening = state === "listening";
  const isProcessing = state === "thinking" || state === "speaking";

  return (
    <div className="flex-1 flex items-center gap-2">
      <button
        onClick={isListening ? stopListening : startListening}
        disabled={disabled || isProcessing}
        className={`p-2 transition-colors ${
          isListening
            ? "bg-[#dc2626]/10 text-[#dc2626] border border-[#dc2626]/40"
            : "text-[#64748b] hover:text-[#0066ff] border border-[#e2e8f0]"
        }`}
        style={{ borderRadius: 4 }}
        title={isListening ? "点击停止" : "点击开始录音"}
      >
        {isListening ? <MicOff size={16} /> : <Mic size={16} />}
      </button>

      <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-[#f8fafc] border border-[#e2e8f0] font-mono text-xs min-h-[36px]">
        {isListening && (
          <Volume2 size={12} className="text-[#0066ff] animate-pulse shrink-0" />
        )}
        {isProcessing && (
          <span className="text-[#0066ff] shrink-0">处理中...</span>
        )}
        {!isProcessing && (
          <span className={displayText ? "text-[#0f172a]" : "text-[#64748b]"}>
            {displayText || (isListening ? "请说话..." : "点击麦克风开始录音")}
          </span>
        )}
      </div>

      {displayText && !isListening && !isProcessing && (
        <button
          onClick={() => {
            if (transcript.trim()) {
              onSend(transcript.trim());
              reset();
            }
          }}
          disabled={disabled}
          className="px-3 py-2 font-mono text-[13px] uppercase tracking-wider border border-[#0066ff] bg-[#0066ff]/15 text-[#0066ff] hover:bg-[#0066ff]/25 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ borderRadius: 4 }}
        >
          <Send size={14} />
        </button>
      )}
    </div>
  );
}
