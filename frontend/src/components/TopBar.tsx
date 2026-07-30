import { NavLink, useNavigate } from "react-router-dom";
import { Activity, AlertTriangle, ClipboardList, Bot, BookOpen, LogOut } from "lucide-react";
import { useClock } from "@/hooks/useClock";
import { useSSE } from "@/hooks/useSSE";
import { useAuth } from "@/hooks/useAuth";
import StatusLight from "@/components/ui/StatusLight";

const STATUS_LABEL: Record<string, string> = {
  connected: "已连接",
  connecting: "连接中",
  disconnected: "已断开",
};

const navItems = [
  { path: "/dashboard", label: "驾驶舱", icon: Activity },
  { path: "/alerts", label: "事件中心", icon: AlertTriangle },
  { path: "/inspections", label: "巡检", icon: ClipboardList },
  { path: "/ai", label: "AI协同", icon: Bot },
  { path: "/knowledge", label: "知识库", icon: BookOpen },
];

export default function TopBar() {
  const now = useClock();
  const { status } = useSSE();
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }
  return (
    <header
      className="relative flex items-center justify-between px-4 h-14 border-b border-[#e2e8f0] bg-white select-none shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-7 h-7 border border-[#0066ff]/60 bg-[#e0ebff]">
          <span className="font-display font-bold text-sm text-[#0066ff]">RT</span>
        </div>
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-base font-bold tracking-wide text-[#0f172a] leading-none">
            轨道智能监测系统
          </h1>
          <span className="font-mono text-[13px] font-semibold text-[#0066ff] bg-[#e0ebff] border border-[#0066ff]/20 px-2 py-0.5 hidden lg:inline" style={{ borderRadius: 4 }}>
            MULTI-AGENT · v4.1
          </span>
        </div>
      </div>

      <nav className="flex items-center gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                [
                  "flex items-center gap-1.5 px-3 py-1.5 font-mono text-[13px] tracking-wide transition-colors",
                  isActive
                    ? "text-[#0066ff] bg-[#0066ff]/10 border-b-2 border-[#0066ff]"
                    : "text-[#475569] hover:text-[#0066ff] hover:bg-[#f1f5f9]",
                ].join(" ")
              }
              style={{ borderRadius: "4px 4px 0 0" }}
            >
              <Icon size={15} strokeWidth={1.75} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="flex items-center gap-4 font-mono text-[13px] uppercase tracking-wider">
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
        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-2 py-1 text-[#64748b] hover:text-[#dc2626] hover:bg-[#fef2f2] border border-[#e2e8f0] hover:border-[#fca5a5] transition-colors cursor-pointer"
          title="退出登录"
        >
          <LogOut size={13} strokeWidth={1.75} />
          <span className="text-[11px] font-medium tracking-wider hidden lg:inline">退出</span>
        </button>
      </div>
    </header>
  );
}
