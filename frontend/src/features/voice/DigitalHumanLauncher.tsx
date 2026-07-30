import { useState, useRef } from "react";
import { Sparkles, Move, GripVertical } from "lucide-react";
import LivingNebulaOrb from "./LivingNebulaOrb";
import type { VoiceState } from "@/types/railway";

interface DigitalHumanLauncherProps {
  onOpen: () => void;
  voiceState?: VoiceState;
}

export default function DigitalHumanLauncher({
  onOpen,
  voiceState = "idle",
}: DigitalHumanLauncherProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingState, setIsDraggingState] = useState(false);

  const isDraggingRef = useRef(false);
  const hasMovedRef = useRef(false);
  const pointerStartRef = useRef({ x: 0, y: 0 });
  const elementStartPosRef = useRef({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    elementStartPosRef.current = { x: rect.left, y: rect.top };
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    isDraggingRef.current = true;
    hasMovedRef.current = false;
    setIsDraggingState(true);
    if (!pos) {
      setPos({ x: rect.left, y: rect.top });
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    if (Math.hypot(dx, dy) > 4) {
      hasMovedRef.current = true;
    }
    const newX = Math.max(12, Math.min(window.innerWidth - 220, elementStartPosRef.current.x + dx));
    const newY = Math.max(12, Math.min(window.innerHeight - 80, elementStartPosRef.current.y + dy));
    setPos({ x: newX, y: newY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingState(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (!hasMovedRef.current) {
      onOpen();
    }
  };

  const containerStyle: React.CSSProperties = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px`, right: "auto", bottom: "auto" }
    : {};

  return (
    <div
      style={containerStyle}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`fixed z-40 flex select-none touch-none flex-col items-end gap-2 ${
        pos ? "" : "bottom-6 right-6"
      } ${isDraggingState ? "cursor-grabbing scale-105" : "cursor-grab"}`}
    >
      <div
        className={`flex items-center gap-2 rounded-2xl border border-blue-500/40 bg-slate-900/95 px-3.5 py-2 text-xs text-slate-100 shadow-2xl backdrop-blur-md transition-all duration-300 pointer-events-none ${
          isHovered && !isDraggingState
            ? "scale-100 translate-y-0 opacity-100"
            : "scale-95 translate-y-2 opacity-0"
        }`}
      >
        <div className="h-2 w-2 animate-ping rounded-full bg-cyan-400" />
        <div>
          <div className="flex items-center gap-1 font-bold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5 text-blue-400" />
            轨智·AI数字人语音助理
          </div>
          <p className="text-[10px] font-sans text-slate-400">
            点击开启语音交互，或按住任意位置拖动悬浮窗
          </p>
        </div>
      </div>

      <div
        className={`group relative flex items-center gap-2.5 rounded-full border bg-slate-900/95 p-2 pr-4 shadow-2xl backdrop-blur-lg ${
          isDraggingState
            ? "border-cyan-400 shadow-cyan-500/40"
            : "border-blue-500/50 hover:border-cyan-400/80"
        } transition-shadow duration-300 hover:shadow-cyan-500/30`}
      >
        <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-blue-600/30 via-cyan-500/20 to-indigo-600/30 blur-md transition-all group-hover:blur-lg" />
        <div className="relative cursor-grab pl-1 text-slate-500 transition-colors active:cursor-grabbing group-hover:text-cyan-400">
          <GripVertical className="h-4 w-4 opacity-75" />
        </div>
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full">
          <LivingNebulaOrb state={voiceState} size={56} interactive={false} />
        </div>
        <div className="relative flex flex-col text-left">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold tracking-tight text-white transition-colors group-hover:text-cyan-200">
              数字人语音
            </span>
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          </div>
          <span className="flex items-center gap-1 font-mono text-[10px] text-cyan-400/90">
            <Move className="h-3 w-3 text-blue-400" /> 按住拖动 · 点击呼唤
          </span>
        </div>
      </div>
    </div>
  );
}
