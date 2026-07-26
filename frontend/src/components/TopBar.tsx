import { useClock } from "@/hooks/useClock";
import { useSSE } from "@/hooks/useSSE";
import StatusLight from "@/components/ui/StatusLight";

const STATUS_LABEL: Record<string, string> = {
  connected: "已连接",
  connecting: "连接中",
  disconnected: "已断开",
};

export default function TopBar() {
  const now = useClock();
  const { status } = useSSE();
  return (
    <header
      className="relative flex items-center justify-between px-4 h-14 border-b border-[#2e4470] bg-[#152238]/95 select-none"
    >
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-7 h-7 border border-[#06b6d4]/60 bg-[#06b6d4]/10">
          <span className="font-display font-bold text-sm text-[#06b6d4]">RT</span>
        </div>
        <div>
          <h1 className="font-display text-sm font-bold tracking-wider text-[#e5e7eb] leading-none">
            轨道智能监测系统
          </h1>
          <span className="font-mono text-[10px] tracking-wider text-[#64748b]">
            MULTI-AGENT · RAILWAY · INTELLIGENT · MONITORING · v4.1
          </span>
        </div>
      </div>

      <div className="flex items-center gap-6 font-mono text-[11px] uppercase tracking-wider">
        <div className="hidden md:flex items-center gap-2 text-[#9ca3af]">
          <span className="text-[#64748b]">SYS</span>
          <StatusLight tone="emerald" pulse />
          <span className="text-[#10b981]">RUNNING</span>
        </div>
        <div className="flex items-center gap-2 text-[#9ca3af]">
          <span className="text-[#64748b]">NET</span>
          <StatusLight
            tone={status === "connected" ? "emerald" : status === "connecting" ? "amber" : "red"}
            pulse={status === "connecting"}
          />
          <span
            className={
              status === "connected"
                ? "text-[#10b981]"
                : status === "connecting"
                  ? "text-[#f59e0b]"
                  : "text-[#ef4444]"
            }
          >
            {STATUS_LABEL[status]}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[#64748b]">UTC+8</span>
          <span className="text-[#e5e7eb] tabular-nums">{now}</span>
        </div>
      </div>
    </header>
  );
}