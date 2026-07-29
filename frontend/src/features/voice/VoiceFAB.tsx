import { Mic, X } from "lucide-react";
import type { VoiceState } from "@/types/railway";

interface Props {
  open: boolean;
  voiceState: VoiceState;
  onToggle: () => void;
}

export default function VoiceFAB({ open, voiceState, onToggle }: Props) {
  const isActive = voiceState !== "idle";

  return (
    <button
      onClick={onToggle}
      className="fixed z-40 flex items-center justify-center transition-all hover:scale-105 active:scale-95"
      style={{
        right: 24,
        bottom: open ? 220 : 24,
        width: 56,
        height: 56,
        borderRadius: "50%",
        background: open ? "#ffffff" : "linear-gradient(135deg, #0066ff 0%, #0052cc 100%)",
        border: open ? "2px solid #0066ff" : "1px solid #0052cc",
        boxShadow: isActive
          ? "0 8px 24px rgba(0, 102, 255, 0.4)"
          : "0 6px 16px rgba(0, 102, 255, 0.25)",
        transitionDuration: "200ms",
      }}
      title={open ? "关闭快速问答" : "语音快速问答"}
      aria-label={open ? "关闭快速问答" : "语音快速问答"}
    >
      {open ? (
        <X size={22} className="text-[#0066ff]" />
      ) : (
        <div className="relative">
          <Mic size={24} className="text-white" />
          {isActive && (
            <span
              className="absolute inset-0 rounded-full animate-ping"
              style={{ background: "rgba(255, 255, 255, 0.4)" }}
            />
          )}
        </div>
      )}
    </button>
  );
}
