import { useRef, useState } from "react";
import { Mic, MicOff, Send, Volume2, X, ExternalLink } from "lucide-react";
import DigitalHuman from "./DigitalHuman";
import { useVoice } from "@/hooks/useVoice";
import { sendQuickVoice } from "@/services/api";
import type { VoiceState } from "@/types/railway";

interface Props {
  open: boolean;
  onClose: () => void;
  railSection?: string | null;
  taskId?: string | null;
}

interface QuickAnswer {
  content: string;
  audioBase64: string | null;
  audioFormat: string | null;
}

export default function QuickAnswerBar({
  open,
  onClose,
  railSection,
  taskId,
}: Props) {
  const [answer, setAnswer] = useState<QuickAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processingState, setProcessingState] = useState<VoiceState>("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const {
    state: recognitionState,
    transcript,
    interimTranscript,
    isSupported,
    startListening,
    stopListening,
    reset: resetVoice,
  } = useVoice({
    onResult: (text) => {
      if (open) handleResult(text);
    },
  });

  const voiceState: VoiceState =
    recognitionState === "listening" ? "listening" : processingState;

  const playAudio = (base64: string | null, format: string | null) => {
    if (!base64 || !format) {
      setProcessingState("idle");
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(`data:audio/${format};base64,${base64}`);
    audioRef.current = audio;
    audio.onended = () => setProcessingState("idle");
    audio.onerror = () => setProcessingState("idle");
    audio.play().catch(() => setProcessingState("idle"));
  };

  const resetAll = () => {
    setAnswer(null);
    setError(null);
    setProcessingState("idle");
    resetVoice();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  };

  const handleResult = async (text: string) => {
    setError(null);
    setProcessingState("thinking");
    try {
      const res = await sendQuickVoice(text, {
        rail_section: railSection,
        task_id: taskId,
      });
      const next: QuickAnswer = {
        content: res.content,
        audioBase64: res.audio_base64,
        audioFormat: res.audio_format,
      };
      setAnswer(next);
      setProcessingState("speaking");
      playAudio(next.audioBase64, next.audioFormat);
    } catch (e) {
      setError(e instanceof Error ? e.message : "快速问答失败");
      setProcessingState("idle");
    }
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const isListening = voiceState === "listening";
  const isProcessing = voiceState === "thinking" || voiceState === "speaking";
  const displayText = transcript || interimTranscript;

  const deepLink = (() => {
    const sp = new URLSearchParams();
    if (answer) sp.set("q", answer.content.slice(0, 120));
    if (railSection) sp.set("section", railSection);
    const qs = sp.toString();
    return `/ai${qs ? `?${qs}` : ""}`;
  })();

  if (!open) return null;

  return (
    <div
      className="fixed z-30 left-1/2 -translate-x-1/2 flex flex-col bg-white border border-[#e2e8f0]"
      style={{
        bottom: 16,
        width: "min(640px, calc(100vw - 32px))",
        borderRadius: 8,
        boxShadow: "0 12px 32px rgba(15, 23, 42, 0.12)",
      }}
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#f1f5f9] bg-[#f8fafc]">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-5 h-5 flex items-center justify-center"
            style={{
              borderRadius: 3,
              background: "#0066ff20",
              border: "1px solid #0066ff40",
            }}
          >
            <Mic size={11} className="text-[#0066ff]" />
          </div>
          <span className="font-display text-xs font-semibold uppercase tracking-wider text-[#0f172a]">
            快速问答
          </span>
          {railSection && (
            <span
              className="font-mono text-[11px] px-1.5 py-0.5 truncate"
              style={{
                background: "#0066ff15",
                color: "#0066ff",
                borderRadius: 2,
                border: "1px solid #0066ff30",
                maxWidth: 180,
              }}
              title={taskId ? `任务 ${taskId}` : "当前区段"}
            >
              {railSection}
            </span>
          )}
        </div>
        <button
          onClick={handleClose}
          className="p-1 text-[#64748b] hover:text-[#0f172a] transition-colors"
          aria-label="关闭"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-3 flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <DigitalHuman state={voiceState} compact />
          <div className="flex-1 flex flex-col gap-1.5">
            {isSupported ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={isListening ? stopListening : startListening}
                  disabled={isProcessing}
                  className={`p-2 transition-colors ${
                    isListening
                      ? "bg-[#dc2626]/10 text-[#dc2626] border border-[#dc2626]/40"
                      : "text-[#64748b] hover:text-[#0066ff] border border-[#e2e8f0]"
                  }`}
                  style={{ borderRadius: 4 }}
                  title={isListening ? "停止" : "开始录音"}
                >
                  {isListening ? <MicOff size={14} /> : <Mic size={14} />}
                </button>
                <div className="flex-1 flex items-center gap-2 px-2.5 py-1.5 bg-[#f8fafc] border border-[#e2e8f0] font-mono text-[11px] min-h-[30px]">
                  {isListening && (
                    <Volume2 size={11} className="text-[#0066ff] animate-pulse shrink-0" />
                  )}
                  {isProcessing && <span className="text-[#0066ff] shrink-0">处理中...</span>}
                  {!isProcessing && (
                    <span className={displayText ? "text-[#0f172a]" : "text-[#64748b]"}>
                      {displayText || (isListening ? "请说话..." : "点击麦克风开始提问")}
                    </span>
                  )}
                </div>
                {displayText && !isListening && !isProcessing && (
                  <button
                    onClick={() => {
                      if (transcript.trim()) handleResult(transcript.trim());
                      resetVoice();
                    }}
                    className="px-2 py-1.5 font-mono text-[11px] border border-[#0066ff] bg-[#0066ff]/15 text-[#0066ff] hover:bg-[#0066ff]/25 transition-colors"
                    style={{ borderRadius: 4 }}
                  >
                    <Send size={12} />
                  </button>
                )}
              </div>
            ) : (
              <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-[#f8fafc] border border-[#e2e8f0] font-mono text-[11px] text-[#64748b]">
                <MicOff size={12} />
                <span>浏览器不支持语音识别，请使用 Chrome 或 Edge</span>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div
            className="bg-[#dc2626]/10 border border-[#dc2626]/40 px-2.5 py-1.5 text-[#dc2626] font-mono text-[11px]"
            style={{ borderRadius: 3 }}
          >
            {error}
          </div>
        )}

        {answer && (
          <div className="border border-[#e2e8f0]" style={{ borderRadius: 4 }}>
            <div
              className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#f1f5f9]"
              style={{ background: "#f8fafc" }}
            >
              <span className="font-mono text-[10px] text-[#64748b] uppercase tracking-wider">
                AI 回答
              </span>
              {answer.audioBase64 && voiceState !== "speaking" && (
                <button
                  onClick={() => {
                    setProcessingState("speaking");
                    playAudio(answer.audioBase64, answer.audioFormat);
                  }}
                  className="flex items-center gap-1 font-mono text-[10px] text-[#0066ff] hover:text-[#0052cc] uppercase tracking-wider"
                >
                  <Volume2 size={10} />
                  重播
                </button>
              )}
            </div>
            <div className="px-2.5 py-2 font-mono text-[12px] text-[#0f172a] leading-relaxed whitespace-pre-wrap">
              {answer.content}
            </div>
            <div
              className="flex items-center justify-end px-2.5 py-1.5 border-t border-[#f1f5f9]"
              style={{ background: "#f8fafc" }}
            >
              <a
                href={deepLink}
                className="flex items-center gap-1 font-mono text-[10px] text-[#0066ff] hover:text-[#0052cc] uppercase tracking-wider"
              >
                <ExternalLink size={10} />
                详细分析
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
