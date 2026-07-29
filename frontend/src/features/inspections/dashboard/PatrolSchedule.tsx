import React, { useState, useMemo, useEffect, useRef } from 'react';
import type { ScheduleEventData } from '@/types/railway';
import { Search, ZoomIn, ZoomOut, Filter, AlertTriangle, GripVertical } from 'lucide-react';

interface PatrolScheduleProps {
  events: ScheduleEventData[];
  isLoading: boolean;
}

const TIMELINE_START = 8;
const TIMELINE_END = 20;
const HOUR_WIDTH = 160;
const ROW_HEIGHT = 48;
const LEFT_COL_WIDTH = 64;

const TOTAL_HOURS = TIMELINE_END - TIMELINE_START;
const TOTAL_WIDTH = TOTAL_HOURS * HOUR_WIDTH;

const UNITS = [
  { id: 'PAT-01', label: 'PAT-01', color: '#0066ff' },
  { id: 'DR-01', label: 'DR-01', color: '#06b6d4' },
  { id: 'PAT-02', label: 'PAT-02', color: '#7c3aed' },
  { id: 'DR-02', label: 'DR-02', color: '#059669' },
];

function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

function minutesToX(min: number): number {
  return (min - TIMELINE_START * 60) * (HOUR_WIDTH / 60);
}

interface CardStyle {
  bg: string;
  border: string;
  text: string;
}

function getCardStyle(color: string, status?: string): CardStyle {
  if (status === 'Completed') {
    return { bg: 'bg-slate-50', border: 'border-slate-200', text: 'text-slate-500' };
  }
  if (status === 'Alert') {
    return { bg: 'bg-[#FFEBEE]', border: 'border-[#FFCDD2]', text: 'text-[#C62828]' };
  }
  switch (color) {
    case 'blue':
      return { bg: 'bg-[#E3F2FD]', border: 'border-[#BBDEFB]', text: 'text-[#1565C0]' };
    case 'cyan':
      return { bg: 'bg-[#E0F7FA]', border: 'border-[#B2EBF2]', text: 'text-[#00838F]' };
    case 'lime':
      return { bg: 'bg-[#E8F5E9]', border: 'border-[#C8E6C9]', text: 'text-[#2E7D32]' };
    case 'orange':
      return { bg: 'bg-[#FFF3E0]', border: 'border-[#FFE0B2]', text: 'text-[#E65100]' };
    default:
      return { bg: 'bg-[#E3F2FD]', border: 'border-[#BBDEFB]', text: 'text-[#1565C0]' };
  }
}

function getUnitColor(subjectId: string): string {
  const unit = UNITS.find((u) => u.id === subjectId);
  return unit?.color || '#0066ff';
}

export const PatrolSchedule: React.FC<PatrolScheduleProps> = ({ events, isLoading }) => {
  const [viewType, setViewType] = useState<'Patrol Units' | 'Work Orders'>('Patrol Units');
  const scrollRef = useRef<HTMLDivElement>(null);

  const [currentTime, setCurrentTime] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now.getHours() * 60 + now.getMinutes());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      const nowX = minutesToX(currentTime);
      scrollRef.current.scrollLeft = Math.max(0, nowX - 200);
    }
  }, [currentTime]);

  const showNow = currentTime >= TIMELINE_START * 60 && currentTime <= TIMELINE_END * 60;
  const nowX = minutesToX(currentTime);

  const hourMarkers = useMemo(() => {
    const markers: number[] = [];
    for (let h = TIMELINE_START; h <= TIMELINE_END; h++) {
      markers.push(h * 60);
    }
    return markers;
  }, []);

  const tasksByUnit = useMemo(() => {
    const map = new Map<string, ScheduleEventData[]>();
    for (const evt of events) {
      const list = map.get(evt.subject_id) ?? [];
      list.push(evt);
      map.set(evt.subject_id, list);
    }
    return map;
  }, [events]);

  const sortedEvents = useMemo(() => {
    if (viewType === 'Patrol Units') return events;
    return [...events].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));
  }, [events, viewType]);

  const ROWS_HEIGHT = UNITS.length * ROW_HEIGHT;
  const HEADER_HEIGHT = 28;

  return (
    <div className="border border-[#e2e8f0] select-none flex flex-col shrink-0 bg-white rounded-lg overflow-hidden" style={{ minHeight: 240, maxHeight: 320 }}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#e2e8f0] shrink-0">
        <div className="flex items-center space-x-3">
          <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
            干线天窗与巡检排班表
          </h3>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded border bg-slate-100 text-slate-600 border-slate-200">
            {events.length} 项运行作业
          </span>
          {events.filter((e) => e.status === 'Alert').length > 0 && (
            <span className="flex items-center gap-1 text-[10px] font-medium text-[#C62828]">
              <AlertTriangle className="w-3 h-3" />
              {events.filter((e) => e.status === 'Alert').length} 预警
            </span>
          )}
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <div className="flex items-center p-0.5 rounded border bg-slate-100 border-slate-200">
            <button
              onClick={() => setViewType('Patrol Units')}
              className={`px-2.5 py-0.5 rounded text-[10px] transition-all font-semibold ${
                viewType === 'Patrol Units'
                  ? 'bg-[#0066ff] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              巡检单元
            </button>
            <button
              onClick={() => setViewType('Work Orders')}
              className={`px-2.5 py-0.5 rounded text-[10px] transition-all font-semibold ${
                viewType === 'Work Orders'
                  ? 'bg-[#0066ff] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              工单列表
            </button>
          </div>

          <div className="flex items-center space-x-0.5 p-0.5 rounded border bg-slate-100 border-slate-200">
            <button className="p-1 rounded hover:text-slate-900 hover:bg-slate-200 text-slate-600">
              <Search className="w-3 h-3" />
            </button>
            <button className="p-1 rounded hover:text-slate-900 hover:bg-slate-200 text-slate-600">
              <ZoomIn className="w-3 h-3" />
            </button>
            <button className="p-1 rounded hover:text-slate-900 hover:bg-slate-200 text-slate-600">
              <ZoomOut className="w-3 h-3" />
            </button>
            <button className="p-1 rounded hover:text-slate-900 hover:bg-slate-200 text-slate-600">
              <Filter className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400 font-mono">加载中...</div>
      ) : viewType === 'Work Orders' ? (
        <div className="flex-1 overflow-auto p-2">
          <div className="space-y-1">
            {sortedEvents.map((evt) => {
              const cardStyle = getCardStyle(evt.color, evt.status);
              const duration = timeToMinutes(evt.end_time) - timeToMinutes(evt.start_time);
              const durationHrs = Math.floor(duration / 60);
              const durationMins = duration % 60;
              return (
                <div
                  key={evt.id}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded border ${cardStyle.bg} ${cardStyle.border} cursor-pointer hover:shadow-sm transition-all`}
                >
                  <div className="w-1 self-stretch rounded-full" style={{ backgroundColor: getUnitColor(evt.subject_id) }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-semibold text-slate-800 truncate">{evt.title}</div>
                    <div className="text-[10px] text-slate-500">{evt.assignee_name} · {evt.area}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`text-[10px] font-medium ${cardStyle.text}`}>{evt.start_time} - {evt.end_time}</div>
                    <div className="text-[9px] text-slate-400">
                      {durationHrs > 0 ? `${durationHrs}h` : ''}{durationMins > 0 ? ` ${durationMins}m` : ''}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div ref={scrollRef} className="flex-1 overflow-auto relative">
          <div style={{ width: `${LEFT_COL_WIDTH + TOTAL_WIDTH}px`, minWidth: '100%' }}>
            <div
              className="sticky top-0 z-20 flex border-b border-slate-200/50 bg-white/90 backdrop-blur-sm"
              style={{ height: HEADER_HEIGHT, width: `${LEFT_COL_WIDTH + TOTAL_WIDTH}px` }}
            >
              <div className="shrink-0 border-r border-slate-100 bg-white" style={{ width: LEFT_COL_WIDTH }} />
              <div className="relative flex-1" style={{ width: TOTAL_WIDTH }}>
                {hourMarkers.map((t) => {
                  const x = minutesToX(t);
                  const isNow = Math.floor(currentTime / 60) === Math.floor(t / 60) && currentTime >= t && currentTime < t + 60;
                  return (
                    <div key={t} className="absolute top-0 h-full" style={{ left: x }}>
                      <span className="absolute top-1 text-[9px] font-mono font-medium text-slate-400 -translate-x-1/2">
                        {formatTime(t)}
                      </span>
                      {isNow && showNow && (
                        <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 rounded bg-rose-600 px-1.5 py-0.5 text-[8px] font-bold text-white whitespace-nowrap shadow-sm z-30">
                          {formatTime(currentTime)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="relative" style={{ height: ROWS_HEIGHT }}>
              {hourMarkers.map((t) => {
                const x = LEFT_COL_WIDTH + minutesToX(t);
                return (
                  <div
                    key={`v-${t}`}
                    className="pointer-events-none absolute top-0 bottom-0 border-l border-slate-100"
                    style={{ left: x }}
                  />
                );
              })}

              {showNow && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-10"
                  style={{ left: LEFT_COL_WIDTH + nowX }}
                >
                  <div className="absolute top-0 bottom-0 w-px bg-rose-500/70" />
                </div>
              )}

              {UNITS.map((unit) => {
                const unitTasks = tasksByUnit.get(unit.id) ?? [];
                return (
                  <div
                    key={unit.id}
                    className="relative border-b border-slate-100 group/row"
                    style={{ height: ROW_HEIGHT }}
                  >
                    <div className="absolute inset-0 hover:bg-slate-50/50 transition-colors pointer-events-none" />

                    <div
                      className="sticky left-0 z-15 flex items-center gap-1.5 px-2 bg-white border-r border-slate-100 h-full"
                      style={{ width: LEFT_COL_WIDTH }}
                    >
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: unit.color }} />
                      <span className="text-[10px] font-mono font-bold text-slate-700 truncate">{unit.label}</span>
                    </div>

                    <div className="absolute top-0 bottom-0" style={{ left: LEFT_COL_WIDTH, width: TOTAL_WIDTH }}>
                      {unitTasks.map((evt) => {
                        const startMin = timeToMinutes(evt.start_time);
                        const endMin = timeToMinutes(evt.end_time);
                        const leftPx = Math.max(0, minutesToX(startMin));
                        const widthPx = Math.max(80, minutesToX(endMin) - minutesToX(startMin));
                        const cardStyle = getCardStyle(evt.color, evt.status);
                        const isAlert = evt.status === 'Alert';
                        const isCompleted = evt.status === 'Completed';

                        return (
                          <div
                            key={evt.id}
                            className={`absolute top-1.5 bottom-1.5 cursor-pointer overflow-hidden rounded border transition-all duration-150 hover:shadow-md ${cardStyle.bg} ${cardStyle.border} ${isCompleted ? 'opacity-60' : ''}`}
                            style={{ left: leftPx, width: widthPx }}
                            title={`${evt.title}\n${evt.assignee_name} · ${evt.area}\n${evt.start_time} - ${evt.end_time}`}
                          >
                            <div className="absolute left-0 top-0 bottom-0 w-1" style={{ backgroundColor: getUnitColor(evt.subject_id) }} />

                            <div className="flex h-full flex-col px-2 pl-2.5 py-1">
                              <div className="flex items-start justify-between gap-0.5">
                                <div className="flex-1 min-w-0">
                                  <div className={`text-[10px] font-semibold truncate leading-tight ${isCompleted ? 'text-slate-400' : 'text-slate-800'}`}>
                                    {evt.title}
                                  </div>
                                  <div className="text-[9px] text-slate-500 truncate">{evt.assignee_name}</div>
                                </div>
                                {isAlert && <AlertTriangle className="w-3 h-3 text-[#C62828] shrink-0 mt-0.5" />}
                              </div>

                              <div className="mt-auto flex items-center justify-between pt-0.5">
                                <div className={`text-[9px] font-medium ${cardStyle.text}`}>{evt.start_time} - {evt.end_time}</div>
                                {evt.priority === '高' && (
                                  <span className="text-[8px] font-bold text-rose-600 bg-rose-100 px-1 rounded">高</span>
                                )}
                              </div>
                            </div>

                            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center opacity-0 group-hover/task:opacity-100 transition-opacity pl-0.5">
                              <GripVertical className="w-2.5 h-2.5 text-slate-300" />
                            </div>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center opacity-0 group-hover/task:opacity-100 transition-opacity pr-0.5">
                              <GripVertical className="w-2.5 h-2.5 text-slate-300" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
