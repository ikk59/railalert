import { NavLink } from "react-router-dom";
import { Activity, AlertTriangle, ClipboardList, Bot, BookOpen } from "lucide-react";
import { useSSE } from "@/hooks/useSSE";

const STATUS_LABEL: Record<string, string> = {
  connected: "CONNECTED",
  connecting: "CONNECTING",
  disconnected: "DISCONNECTED",
};

const items = [
  { path: "/dashboard", label: "智能驾驶舱", code: "DASH", icon: Activity },
  { path: "/alerts", label: "智能事件中心", code: "ALRT", icon: AlertTriangle },
  { path: "/inspections", label: "巡检任务", code: "INSP", icon: ClipboardList },
  { path: "/ai", label: "智能体协同中心", code: "AICH", icon: Bot },
  { path: "/knowledge", label: "铁路知识大脑", code: "KNWL", icon: BookOpen },
];

export default function SideNav() {
  const { status } = useSSE();
  return (
    <nav className="w-[200px] shrink-0 border-r border-white/10 bg-[#0b1221] flex flex-col">
      <div className="flex flex-col gap-1 p-2">
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <NavLink
              key={it.path}
              to={it.path}
              className={({ isActive }) =>
                [
                  "group relative flex items-center gap-3 px-3 py-2.5 transition-colors duration-200",
                  isActive
                    ? "bg-[#0066ff] text-white font-semibold shadow-[0_0_10px_rgba(0,102,255,0.3)]"
                    : "hover:bg-white/[0.1] rounded",
                ].join(" ")
              }
              style={{ borderRadius: 4 }}
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={16}
                    strokeWidth={1.75}
                    className={isActive ? "text-white" : "text-[#94a3b8] group-hover:text-[#f8fafc]"}
                  />
                  <div className="flex flex-col leading-none">
                    <span
                      className={`text-sm tracking-wide ${isActive ? "text-white" : "text-[#94a3b8] group-hover:text-[#f8fafc]"}`}
                    >
                      {it.label}
                    </span>
                    <span
                      className={`mt-1 font-mono text-[11px] tracking-wider ${isActive ? "text-white/70" : "text-[#64748b]"}`}
                    >
                      [{it.code}]
                    </span>
                  </div>
                </>
              )}
            </NavLink>
          );
        })}
      </div>

      <div className="mt-auto p-3 border-t border-[#1e293b] bg-black/20">
        <div className="font-mono text-[11px] text-[#64748b] tracking-wider leading-relaxed">
          <div className="text-[#f8fafc] font-semibold">SECTOR · K100+200</div>
          <div
            className={
              status === "connected"
                ? "text-[#059669]"
                : status === "connecting"
                  ? "text-[#d97706]"
                  : "text-[#dc2626]"
            }
          >
            ● {STATUS_LABEL[status]}
          </div>
        </div>
      </div>
    </nav>
  );
}
