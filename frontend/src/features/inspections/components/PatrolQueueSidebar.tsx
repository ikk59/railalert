import { useState } from "react";
import { Clock } from "lucide-react";
import type { PatrolTask } from "../types";

interface PatrolQueueSidebarProps {
  tasks: PatrolTask[];
  selectedTaskId: string | null;
  onSelectTask: (task: PatrolTask) => void;
  onOpenCreateModal: () => void;
}

export const PatrolQueueSidebar: React.FC<PatrolQueueSidebarProps> = ({
  tasks,
  selectedTaskId,
  onSelectTask,
  onOpenCreateModal,
}) => {
  const [filterType, setFilterType] = useState<string>("全部");

  const filterTabs = ["全部", "上行线", "下行线", "工人", "无人机", "预警"];

  const filteredTasks = tasks.filter((t) => {
    if (filterType === "全部") return true;
    if (filterType === "上行线") return t.lineType === "上行线";
    if (filterType === "下行线") return t.lineType === "下行线";
    if (filterType === "工人") return t.roleType === "WORKER";
    if (filterType === "无人机") return t.roleType === "DRONE";
    if (filterType === "预警") return t.status === "异常";
    return true;
  });

  return (
    <aside className="w-80 bg-white border-r border-slate-200 flex flex-col h-full z-20 shrink-0 font-sans select-none">
      <div className="p-3 border-b border-slate-100 bg-slate-50/50">
        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
          03 · INSPECTIONS
        </div>
        <div className="flex items-center justify-between mt-0.5">
          <h2 className="font-black text-sm text-slate-800 tracking-tight">巡检任务仪表盘</h2>
          <button
            onClick={onOpenCreateModal}
            className="text-[11px] font-extrabold text-white bg-blue-600 hover:bg-blue-700 px-2.5 py-1 rounded-lg shadow-2xs transition-all active:scale-95 flex items-center space-x-1"
          >
            <span>+ 新建任务</span>
          </button>
        </div>
      </div>

      <div className="p-3 space-y-2 border-b border-slate-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5">
            <span className="font-extrabold text-xs text-slate-800">干线巡检队列 (PATROL)</span>
          </div>
          <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full border border-slate-200">
            {tasks.length} 个任务
          </span>
        </div>

        <div className="flex items-center space-x-1 overflow-x-auto pb-1 no-scrollbar text-[11px]">
          {filterTabs.map((tab) => {
            const isActive = filterType === tab;
            return (
              <button
                key={tab}
                onClick={() => setFilterType(tab)}
                className={`px-2.5 py-1 rounded-md font-bold shrink-0 transition-all ${
                  isActive
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filteredTasks.map((task) => {
          const isSelected = selectedTaskId === task.id;

          return (
            <div
              key={task.id}
              onClick={() => onSelectTask(task)}
              className={`p-3 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? "bg-blue-50/70 border-blue-500 ring-1 ring-blue-500/30 shadow-xs"
                  : "bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50/80"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center space-x-2">
                  <span className="font-black text-xs text-slate-800 font-mono">{task.id}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${
                      task.lineType === "上行线"
                        ? "bg-blue-50 text-blue-600 border-blue-200"
                        : "bg-purple-50 text-purple-600 border-purple-200"
                    }`}
                  >
                    {task.lineType}
                  </span>
                </div>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    task.status === "已完成"
                      ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                      : task.status === "执行中"
                        ? "bg-amber-50 text-amber-600 border border-amber-200 animate-pulse"
                        : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {task.status}
                </span>
              </div>

              <div className="text-xs font-semibold text-slate-700 flex items-center justify-between mb-1">
                <span className="font-mono text-slate-800">{task.mileageRange}</span>
                <span className="text-[10px] font-mono text-slate-400">{task.intervalDist}</span>
              </div>

              <div className="flex items-center text-[10px] font-mono text-slate-400 mb-2">
                <Clock className="w-3 h-3 mr-1 text-slate-400" />
                <span>{task.durationStr}</span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="flex items-center space-x-2">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-white text-[10px] ${
                      task.roleType === "DRONE"
                        ? "bg-blue-500"
                        : task.roleType === "WORKER"
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                    }`}
                  >
                    {task.roleType === "DRONE" ? "无" : task.assigneeName.slice(0, 1)}
                  </div>
                  <div>
                    <span className="font-bold text-xs text-slate-800 block leading-tight">
                      {task.assigneeName}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono block">
                      ({task.roleType})
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
