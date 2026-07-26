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
    <nav className="w-[200px] shrink-0 border-r border-[#2e4470] bg-[#152238]/95 flex flex-col">
      <div className="flex flex-col gap-1 p-2">
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <NavLink
              key={it.path}
              to={it.path}
              className={({ isActive }) =>
                [
                  "group relative flex items-center gap-3 px-3 py-2.5 border-b border-transparent transition-colors duration-200",
                  isActive
                    ? "bg-[#06b6d4]/10 border-l-2 border-l-[#06b6d4]"
                    : "hover:bg-white/[0.03] border-l-2 border-l-transparent",
                ].join(" ")
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={16}
                    strokeWidth={1.75}
                    className={isActive ? "text-[#06b6d4]" : "text-[#9ca3af] group-hover:text-[#e5e7eb]"}
                  />
                  <div className="flex flex-col leading-none">
                    <span
                      className={`text-sm tracking-wide ${isActive ? "text-[#e5e7eb]" : "text-[#9ca3af] group-hover:text-[#e5e7eb]"}`}
                    >
                      {it.label}
                    </span>
                    <span
                      className={`mt-1 font-mono text-[10px] tracking-wider ${isActive ? "text-[#06b6d4]" : "text-[#64748b]"}`}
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

      <div className="mt-auto p-3 border-t border-[#2e4470]">
        <div className="font-mono text-[10px] text-[#64748b] tracking-wider leading-relaxed">
          <div>SECTOR · K100+200</div>
          <div
            className={
              status === "connected"
                ? "text-[#10b981]"
                : status === "connecting"
                  ? "text-[#f59e0b]"
                  : "text-[#ef4444]"
            }
          >
            ● {STATUS_LABEL[status]}
          </div>
        </div>
      </div>
    </nav>
  );
}