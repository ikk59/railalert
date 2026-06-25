import { NavLink } from "react-router-dom";
import { Activity, AlertTriangle, ClipboardList, Bot, BookOpen } from "lucide-react";

const items = [
  { path: "/dashboard", label: "实时监控", code: "DASH", icon: Activity },
  { path: "/alerts", label: "告警管理", code: "ALRT", icon: AlertTriangle },
  { path: "/inspections", label: "巡检任务", code: "INSP", icon: ClipboardList },
  { path: "/ai", label: "AI 分析", code: "AICH", icon: Bot },
  { path: "/knowledge", label: "知识库", code: "KNWL", icon: BookOpen },
];

export default function SideNav() {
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
          <div>NODES · 1248 / 1304</div>
          <div className="text-[#10b981] mt-1">● ALL SYSTEMS NOMINAL</div>
        </div>
      </div>
    </nav>
  );
}