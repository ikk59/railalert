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
      className="relative flex items-center justify-between px-6 h-16 border-b border-[#e2e8f0] bg-white select-none shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-7 h-7 border border-[#0066ff]/60 bg-[#e0ebff]">
          <span className="font-display font-bold text-sm text-[#0066ff]">RT</span>
        </div>
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-base font-bold tracking-wide text-[#0f172a] leading-none">
            轨道智能监测系统
          </h1>
          <span className="font-mono text-[11px] font-semibold text-[#0066ff] bg-[#e0ebff] border border-[#0066ff]/20 px-2 py-0.5" style={{ borderRadius: 4 }}>
            MULTI-AGENT · RAILWAY · v4.1
          </span>
        </div>
      </div>

      <div className="flex items-center gap-5 font-mono text-xs uppercase tracking-wider">
        <div className="hidden md:flex items-center gap-2 text-[#475569]">
          <span className="text-[#64748b] font-medium">SYS</span>
          <StatusLight tone="emerald" pulse />
          <span className="text-[#0f172a] font-semibold">RUNNING</span>
        </div>
        <div className="flex items-center gap-2 text-[#475569]">
          <span className="text-[#64748b] font-medium">NET</span>
          <StatusLight
            tone={status === "connected" ? "emerald" : status === "connecting" ? "amber" : "red"}
            pulse={status === "connecting"}
          />
          <span
            className={
              status === "connected"
                ? "text-[#0f172a] font-semibold"
                : status === "connecting"
                  ? "text-[#d97706] font-semibold"
                  : "text-[#dc2626] font-semibold"
            }
          >
            {STATUS_LABEL[status]}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[#0f172a] font-semibold tabular-nums">UTC+8 {now}</span>
        </div>
      </div>
    </header>
  );
}
