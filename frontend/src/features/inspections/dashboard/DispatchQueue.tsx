import React, { useState } from 'react';
import type { DispatchTask, StatusFilter } from '@/types/railway';
import { Clock, Phone, MessageSquare, MapPin } from 'lucide-react';

interface DispatchQueueProps {
  tasks: DispatchTask[];
  selectedId: string | null;
  onSelect: (taskId: string) => void;
  isLoading: boolean;
}

const FILTER_OPTIONS: { key: StatusFilter; label: string }[] = [
  { key: 'All', label: '全部' },
  { key: 'Upbound Line', label: '上行线' },
  { key: 'Downbound Line', label: '下行线' },
  { key: 'Worker', label: '工人' },
  { key: 'Drone', label: '无人机' },
  { key: 'Alert', label: '预警' },
];

const STATUS_LABEL: Record<string, string> = {
  OnPatrol: '巡查中',
  Inspecting: '探伤检测',
  Waiting: '待命',
  Alert: '隐患预警',
  Completed: '已完成',
};

function getStatusBadge(status: string): string {
  switch (status) {
    case 'OnPatrol':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'Inspecting':
      return 'bg-blue-50 text-blue-700 border border-blue-200';
    case 'Waiting':
      return 'bg-amber-50 text-amber-700 border border-amber-200';
    case 'Alert':
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    case 'Completed':
      return 'bg-teal-50 text-teal-700 border border-teal-200';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

function getProgressBarClass(status: string): string {
  switch (status) {
    case 'OnPatrol':
      return 'bg-striped-green';
    case 'Inspecting':
      return 'bg-striped-cyan';
    case 'Alert':
      return 'bg-striped-orange';
    default:
      return 'bg-[#0066ff]';
  }
}

export const DispatchQueue: React.FC<DispatchQueueProps> = ({
  tasks,
  selectedId,
  onSelect,
  isLoading,
}) => {
  const [activeFilter, setActiveFilter] = useState<StatusFilter>('All');

  const filteredTasks = tasks.filter((t) => {
    if (activeFilter === 'All') return true;
    if (activeFilter === 'Upbound Line') return t.line_direction === 'Upbound';
    if (activeFilter === 'Downbound Line') return t.line_direction === 'Downbound';
    if (activeFilter === 'Worker') return t.subject_type === 'Worker';
    if (activeFilter === 'Drone') return t.subject_type === 'Drone';
    if (activeFilter === 'Alert') return t.status === 'Alert';
    return true;
  });

  return (
    <div className="w-72 border-r border-[#e2e8f0] flex flex-col h-full select-none overflow-hidden shrink-0 bg-white rounded-lg border">
      <div className="p-3 pb-2 border-b border-[#e2e8f0]">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-bold text-xs uppercase tracking-wider text-slate-800">
            干线巡检队列 (PATROL)
          </h2>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border bg-slate-100 text-slate-600 border-slate-200">
            {filteredTasks.length} 个任务
          </span>
        </div>

        <div className="flex items-center space-x-1 overflow-x-auto no-scrollbar pb-1">
          {FILTER_OPTIONS.map((f) => {
            const isActive = activeFilter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setActiveFilter(f.key)}
                className={`px-2 py-0.5 text-[10px] rounded-md transition-all whitespace-nowrap font-semibold ${
                  isActive
                    ? 'bg-[#0066ff] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {isLoading && (
          <div className="text-center text-xs text-slate-400 py-8 font-mono">加载中...</div>
        )}
        {!isLoading && filteredTasks.length === 0 && (
          <div className="text-center text-xs text-slate-400 py-8 font-mono">暂无任务</div>
        )}
        {filteredTasks.map((task) => {
          const isSelected = task.id === selectedId;
          const isDrone = task.subject_type === 'Drone';
          return (
            <div
              key={task.id}
              onClick={() => onSelect(task.id)}
              className={`p-3 rounded-lg border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-white border-[#0066ff] shadow-md ring-2 ring-[#0066ff]/20'
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center space-x-1.5">
                  <span className="font-mono text-[11px] font-bold tracking-wide text-slate-900">
                    {task.id}
                  </span>
                  <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                    task.line_direction === 'Upbound'
                      ? 'bg-blue-100 text-blue-700 border border-blue-200'
                      : 'bg-purple-100 text-purple-700 border border-purple-200'
                  }`}>
                    {task.line_direction === 'Upbound' ? '上行线' : '下行线'}
                  </span>
                </div>
                <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${getStatusBadge(task.status)}`}>
                  {STATUS_LABEL[task.status] || task.status}
                </span>
              </div>

              <div className="flex items-center text-[11px] font-medium mb-1 space-x-1 text-slate-700">
                <MapPin className="w-3 h-3 text-[#0066ff] shrink-0" />
                <span className="truncate">
                  {task.origin} <span className="text-slate-400">&rarr;</span> {task.destination}
                </span>
              </div>

              <div className="flex items-center justify-between text-[10px] mb-2 text-slate-500">
                <div className="flex items-center space-x-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>{task.time_left}</span>
                </div>
                <span className="font-mono">{task.distance_km} km 区间</span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 mb-2">
                <div className="flex items-center space-x-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold text-white ${
                    isDrone ? 'bg-cyan-600' : 'bg-emerald-600'
                  }`}>
                    {task.driver.name.charAt(0)}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold leading-tight text-slate-800">
                      {task.driver.name}
                    </p>
                    <p className="text-[9px] font-mono flex items-center space-x-1 text-slate-500">
                      <span className={`w-1.5 h-1.5 rounded-full ${isDrone ? 'bg-cyan-400' : 'bg-emerald-400'}`} />
                      <span>{isDrone ? '无人机 (DRONE)' : '巡检工人 (WORKER)'}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-0.5">
                  <button
                    onClick={(e) => { e.stopPropagation(); }}
                    className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                    title="呼叫现场"
                  >
                    <Phone className="w-3 h-3" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); }}
                    className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                    title="实时图传"
                  >
                    <MessageSquare className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full overflow-hidden border bg-slate-100 border-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${getProgressBarClass(task.status)}`}
                  style={{ width: `${task.progress_percent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
