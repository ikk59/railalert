import { useState } from "react";
import type { VoiceState } from "@/types/railway";

interface Props {
  state: VoiceState;
  compact?: boolean;
}

export default function DigitalHuman({ state, compact = false }: Props) {
  const size = compact ? 48 : 80;

  return (
    <div
      className="flex items-center justify-center"
      style={{ width: size, height: size, margin: "0 auto" }}
    >
      <div
        className="relative flex items-center justify-center"
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          background: "linear-gradient(135deg, #0066ff20 0%, #0066ff10 100%)",
          border: "2px solid #0066ff40",
        }}
      >
        {state === "idle" && <IdleAnimation size={size} />}
        {state === "listening" && <ListeningAnimation size={size} />}
        {state === "thinking" && <ThinkingAnimation size={size} />}
        {state === "speaking" && <SpeakingAnimation size={size} />}
      </div>
    </div>
  );
}

function IdleAnimation({ size }: { size: number }) {
  const dotSize = Math.max(6, size * 0.08);
  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{
        animation: "dh-pulse 2s ease-in-out infinite",
      }}
    >
      <div
        style={{
          width: dotSize,
          height: dotSize,
          borderRadius: "50%",
          background: "#0066ff",
          boxShadow: "0 0 8px #0066ff80",
        }}
      />
    </div>
  );
}

function ListeningAnimation({ size }: { size: number }) {
  const barCount = 5;
  const barWidth = Math.max(3, size * 0.04);
  const barGap = Math.max(2, size * 0.03);
  const maxBarHeight = size * 0.4;

  return (
    <div className="absolute inset-0 flex items-center justify-center gap-0">
      <div
        className="flex items-center"
        style={{ gap: barGap }}
      >
        {Array.from({ length: barCount }).map((_, i) => (
          <div
            key={i}
            style={{
              width: barWidth,
              height: maxBarHeight * 0.6,
              background: "#0066ff",
              borderRadius: barWidth / 2,
              animation: `dh-waveBar 0.8s ease-in-out infinite`,
              animationDelay: `${i * 0.1}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function ThinkingAnimation({ size }: { size: number }) {
  const dotSize = Math.max(4, size * 0.06);
  const dotGap = Math.max(4, size * 0.08);

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <div
        className="flex items-center"
        style={{ gap: dotGap }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              width: dotSize,
              height: dotSize,
              borderRadius: "50%",
              background: "#0066ff",
              animation: "dh-thinkingDot 1.4s ease-in-out infinite",
              animationDelay: `${i * 0.2}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function SpeakingAnimation({ size }: { size: number }) {
  const barCount = 7;
  const barWidth = Math.max(2, size * 0.03);
  const barGap = Math.max(1, size * 0.02);
  const maxBarHeight = size * 0.35;

  const [heights] = useState(() => {
    return Array.from({ length: barCount }, () => 0.4 + Math.random() * 0.6);
  });

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <div
        className="flex items-center"
        style={{ gap: barGap }}
      >
        {heights.map((h, i) => (
          <div
            key={i}
            style={{
              width: barWidth,
              height: maxBarHeight * h,
              background: "#0066ff",
              borderRadius: barWidth / 2,
              animation: `dh-speakingBar 0.6s ease-in-out infinite`,
              animationDelay: `${i * 0.08}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
