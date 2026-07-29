import React, { useState, useRef, useCallback, useEffect } from 'react';
import type { DispatchTask } from '@/types/railway';
import { ZoomIn, ZoomOut, RefreshCw, User, Compass, Navigation } from 'lucide-react';

interface RailwayMapProps {
  tasks: DispatchTask[];
  selectedId: string | null;
}

const VIEW_W = 2400;
const VIEW_H = 1400;

const KM_START = 100;
const KM_END = 160;
const KM_RANGE = KM_END - KM_START;

const TRACK_UP_Y = 520;
const TRACK_DN_Y = 720;

function kmToX(km: number): number {
  return 200 + ((km - KM_START) / KM_RANGE) * 2000;
}

interface Landmark {
  km: number;
  label: string;
  icon: string;
  side: 'up' | 'down' | 'both';
}

const LANDMARKS: Landmark[] = [
  { km: 105, label: 'K105 会让站', icon: '', side: 'both' },
  { km: 112, label: 'K112 特大桥', icon: '🌉', side: 'both' },
  { km: 118, label: 'K118 隧道口', icon: '🚇', side: 'both' },
  { km: 125, label: 'K125 道岔区', icon: '', side: 'both' },
  { km: 132, label: 'K132 桥梁段', icon: '🌉', side: 'both' },
  { km: 138, label: 'K138 信号所', icon: '📡', side: 'up' },
  { km: 145, label: 'K145 工区', icon: '🏗️', side: 'down' },
  { km: 152, label: 'K152 隧道口', icon: '🚇', side: 'both' },
  { km: 157, label: 'K157 会让站', icon: '🏠', side: 'both' },
];

const ROADS = [
  { x1: 600, y1: 200, x2: 700, y2: 1000, label: 'G312 国道' },
  { x1: 1400, y1: 100, x2: 1500, y2: 1100, label: 'S205 省道' },
  { x1: 1900, y1: 300, x2: 2000, y2: 900, label: 'X018 县道' },
];

const TERRAIN_PATCHES = [
  { x: 0, y: 0, w: 600, h: 400, color: '#d5e8d4', label: '农田' },
  { x: 600, y: 0, w: 500, h: 300, color: '#dae8fc', label: '城镇居民区' },
  { x: 1100, y: 0, w: 700, h: 350, color: '#e1d5e7', label: '丘陵地带' },
  { x: 1800, y: 0, w: 600, h: 400, color: '#d5e8d4', label: '农田' },
  { x: 0, y: 900, w: 800, h: 500, color: '#fff2cc', label: '湿地保护区' },
  { x: 800, y: 950, w: 600, h: 450, color: '#d5e8d4', label: '农田' },
  { x: 1400, y: 900, w: 1000, h: 500, color: '#e1d5e7', label: '山地区域' },
];

function generateTies(startX: number, endX: number): number[] {
  const ties: number[] = [];
  for (let x = startX; x <= endX; x += 36) {
    ties.push(x);
  }
  return ties;
}

export const RailwayMap: React.FC<RailwayMapProps> = ({ tasks, selectedId }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isSimulating, setIsSimulating] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const selectedTask = tasks.find((t) => t.id === selectedId) || tasks.find((t) => t.status === 'OnPatrol' || t.status === 'Inspecting') || tasks[0];

  const isDrone = selectedTask?.subject_type === 'Drone';
  const km = selectedTask ? KM_START + (selectedTask.progress_percent / 100) * KM_RANGE : KM_START + KM_RANGE / 2;
  const markerX = kmToX(km);
  const markerY = selectedTask?.line_direction === 'Upbound' ? TRACK_UP_Y : TRACK_DN_Y;

  const upTies = generateTies(kmToX(KM_START), kmToX(KM_END));
  const dnTies = generateTies(kmToX(KM_START), kmToX(KM_END));

  const trackPath = useCallback((y: number) => {
    const sx = kmToX(KM_START);
    const ex = kmToX(KM_END);
    const midX = (sx + ex) / 2;
    return `M ${sx} ${y} C ${sx + 300} ${y - 30} ${midX - 100} ${y + 20} ${midX} ${y + 10} C ${midX + 100} ${y} ${ex - 200} ${y - 15} ${ex} ${y + 5}`;
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: panOffset.x, panY: panOffset.y };
  }, [panOffset]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setPanOffset({
      x: Math.max(-800, Math.min(800, dragStart.current.panX + dx)),
      y: Math.max(-400, Math.min(400, dragStart.current.panY + dy)),
    });
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoomLevel((z) => Math.max(0.5, Math.min(3.0, +(z + delta).toFixed(1))));
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const prevent = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', prevent, { passive: false });
    return () => el.removeEventListener('wheel', prevent);
  }, []);

  const handleZoomIn = () => setZoomLevel((z) => Math.min(3.0, +(z + 0.2).toFixed(1)));
  const handleZoomOut = () => setZoomLevel((z) => Math.max(0.5, +(z - 0.2).toFixed(1)));
  const handleReset = () => { setZoomLevel(1); setPanOffset({ x: 0, y: 0 }); };

  if (!selectedTask) return <div className="flex-1 bg-white rounded-lg border border-[#e2e8f0] flex items-center justify-center text-slate-400 text-xs font-mono">暂无巡检数据</div>;

  const scale = zoomLevel;
  const tx = panOffset.x;
  const ty = panOffset.y;

  return (
    <div
      ref={containerRef}
      className={`flex-1 relative overflow-hidden select-none bg-white rounded-lg border border-[#e2e8f0] ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
    >
      <div className="absolute top-3 left-3 z-20 flex items-center space-x-3 backdrop-blur-md px-3 py-1.5 rounded-lg border shadow-sm text-[11px] font-semibold bg-white/90 border-slate-200 text-slate-800">
        <div className="flex items-center space-x-1.5">
          <span className="w-3 h-1 bg-[#0066ff] rounded-sm" />
          <span>上行线</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-3 h-1 bg-[#7c3aed] rounded-sm" />
          <span>下行线</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 bg-cyan-500 rounded-full animate-pulse" />
          <span>无人机</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full" />
          <span>工人</span>
        </div>
      </div>

      <div className="absolute top-3 right-3 z-20 flex items-center space-x-2">
        <div className="flex items-center backdrop-blur-md p-1 rounded-lg border space-x-0.5 bg-white/90 border-slate-200 shadow-xs">
          <button onClick={handleZoomIn} className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors" title="放大">
            <ZoomIn className="w-4 h-4" />
          </button>
          <button onClick={handleZoomOut} className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors" title="缩小">
            <ZoomOut className="w-4 h-4" />
          </button>
          <button onClick={handleReset} className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors" title="重置视图">
            <Navigation className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsSimulating((s) => !s)}
            className={`p-1.5 rounded transition-colors ${isSimulating ? 'text-[#0066ff] bg-blue-50' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
            title="模拟推演"
          >
            <RefreshCw className={`w-4 h-4 ${isSimulating ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <div className="backdrop-blur-md px-2 py-1 rounded-lg border bg-white/90 border-slate-200 shadow-xs text-[10px] font-mono text-slate-500">
          K{Math.floor(km)}+{String(Math.round((km % 1) * 1000)).padStart(3, '0')} · {Math.round(zoomLevel * 100)}%
        </div>
      </div>

      <div className="w-full h-full flex items-center justify-center">
        <svg
          className="w-full h-full"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="xMidYMid meet"
          style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})`, transformOrigin: 'center center', transition: isDragging ? 'none' : 'transform 0.2s ease-out' }}
        >
          <defs>
            <pattern id="gis-grid" width="100" height="100" patternUnits="userSpaceOnUse">
              <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#d1d5db" strokeWidth="0.5" />
            </pattern>
            <pattern id="gis-grid-major" width="500" height="500" patternUnits="userSpaceOnUse">
              <path d="M 500 0 L 0 0 0 500" fill="none" stroke="#9ca3af" strokeWidth="1" />
            </pattern>
            <filter id="glow-up" x="-10%" y="-50%" width="120%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <filter id="glow-dn" x="-10%" y="-50%" width="120%" height="200%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          <rect width={VIEW_W} height={VIEW_H} fill="#f8fafc" />
          <rect width={VIEW_W} height={VIEW_H} fill="url(#gis-grid)" />
          <rect width={VIEW_W} height={VIEW_H} fill="url(#gis-grid-major)" />

          {TERRAIN_PATCHES.map((p, i) => (
            <g key={`terrain-${i}`}>
              <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={p.color} opacity="0.5" rx="8" />
              <text x={p.x + 12} y={p.y + 20} fontSize="11" fill="#6b7280" fontFamily="sans-serif">{p.label}</text>
            </g>
          ))}

          {ROADS.map((r, i) => (
            <g key={`road-${i}`}>
              <line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke="#d1d5db" strokeWidth="12" strokeLinecap="round" />
              <line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke="#e5e7eb" strokeWidth="2" strokeDasharray="8 6" />
              <text x={(r.x1 + r.x2) / 2 + 15} y={(r.y1 + r.y2) / 2} fontSize="10" fill="#9ca3af" fontFamily="sans-serif" transform={`rotate(-10, ${(r.x1 + r.x2) / 2}, ${(r.y1 + r.y2) / 2})`}>{r.label}</text>
            </g>
          ))}

          {[TRACK_UP_Y, TRACK_DN_Y].map((trackY, ti) => {
            const upPath = trackPath(trackY);
            return (
              <g key={`track-group-${ti}`}>
                <path d={upPath} fill="none" stroke="#cbd5e1" strokeWidth="36" strokeLinecap="round" opacity="0.7" />
                <path d={upPath} fill="none" stroke={ti === 0 ? '#0066ff' : '#7c3aed'} strokeWidth="3" filter={ti === 0 ? 'url(#glow-up)' : 'url(#glow-dn)'} />
                <path d={trackPath(trackY + (ti === 0 ? -8 : 8))} fill="none" stroke={ti === 0 ? '#0066ff' : '#7c3aed'} strokeWidth="3" filter={ti === 0 ? 'url(#glow-up)' : 'url(#glow-dn)'} />
              </g>
            );
          })}

          {upTies.map((x, i) => (
            <line key={`up-tie-${i}`} x1={x} y1={TRACK_UP_Y - 16} x2={x} y2={TRACK_UP_Y + 16} stroke="#94a3b8" strokeWidth="2.5" />
          ))}
          {dnTies.map((x, i) => (
            <line key={`dn-tie-${i}`} x1={x} y1={TRACK_DN_Y - 16} x2={x} y2={TRACK_DN_Y + 16} stroke="#94a3b8" strokeWidth="2.5" />
          ))}

          <path d={`M ${kmToX(KM_START)} ${TRACK_UP_Y - 30} C ${kmToX(KM_START) + 300} ${TRACK_UP_Y - 60} ${kmToX(130) - 100} ${TRACK_UP_Y - 10} ${kmToX(130)} ${TRACK_UP_Y - 20} C ${kmToX(130) + 100} ${TRACK_UP_Y - 30} ${kmToX(KM_END) - 200} ${TRACK_UP_Y - 45} ${kmToX(KM_END)} ${TRACK_UP_Y - 25}`} fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="6 4" opacity="0.4" />
          <path d={`M ${kmToX(KM_START)} ${TRACK_DN_Y + 30} C ${kmToX(KM_START) + 300} ${TRACK_DN_Y + 60} ${kmToX(130) - 100} ${TRACK_DN_Y + 40} ${kmToX(130)} ${TRACK_DN_Y + 50} C ${kmToX(130) + 100} ${TRACK_DN_Y + 60} ${kmToX(KM_END) - 200} ${TRACK_DN_Y + 45} ${kmToX(KM_END)} ${TRACK_DN_Y + 55}`} fill="none" stroke="#c084fc" strokeWidth="1" strokeDasharray="6 4" opacity="0.4" />

          {LANDMARKS.map((lm, i) => {
            const lx = kmToX(lm.km);
            const ly = lm.side === 'up' ? TRACK_UP_Y - 55 : lm.side === 'down' ? TRACK_DN_Y + 60 : TRACK_UP_Y - 55;
            return (
              <g key={`lm-${i}`}>
                <text x={lx} y={ly - 12} fontSize="14" textAnchor="middle">{lm.icon}</text>
                <text x={lx} y={ly} fontSize="10" fill="#64748b" fontFamily="monospace" textAnchor="middle" fontWeight="600">{lm.label}</text>
              </g>
            );
          })}

          {Array.from({ length: KM_RANGE + 1 }, (_, i) => KM_START + i).filter((km) => km % 5 === 0).map((km) => {
            const x = kmToX(km);
            return (
              <g key={`km-${km}`}>
                <line x1={x} y1={TRACK_UP_Y - 42} x2={x} y2={TRACK_UP_Y - 34} stroke="#94a3b8" strokeWidth="1.5" />
                <line x1={x} y1={TRACK_DN_Y + 34} x2={x} y2={TRACK_DN_Y + 42} stroke="#94a3b8" strokeWidth="1.5" />
                <text x={x} y={TRACK_UP_Y - 46} fontSize="9" fill="#94a3b8" fontFamily="monospace" textAnchor="middle">K{km}</text>
              </g>
            );
          })}

          {isDrone && isSimulating && (
            <g transform={`translate(${markerX}, ${markerY - 60})`}>
              <polygon points="0,0 -40,65 40,65" fill="url(#drone-scan-def)" opacity="0.25" />
              <ellipse cx="0" cy="65" rx="40" ry="10" fill="#06b6d4" opacity="0.15" stroke="#06b6d4" strokeWidth="1.5" strokeDasharray="3 3" />
              <defs>
                <linearGradient id="drone-scan-def" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.02" />
                </linearGradient>
              </defs>
            </g>
          )}
        </svg>
      </div>

      <div
        className="absolute z-10 transition-all duration-700 ease-out pointer-events-none"
        style={{
          top: '50%',
          left: '50%',
          transform: `translate(calc(-50% + ${(markerX / VIEW_W - 0.5) * 100}%), calc(-50% + ${(markerY / VIEW_H - 0.5) * 100}%))`,
        }}
      >
        <div className="relative flex items-center justify-center">
          <div className={`w-12 h-12 rounded-full animate-ping absolute ${isDrone ? 'bg-cyan-500/20' : 'bg-emerald-500/20'}`} />
          <div className={`w-9 h-9 rounded-full border-2 flex items-center justify-center shadow-lg bg-white ${isDrone ? 'border-cyan-500 text-cyan-500 shadow-cyan-500/30' : 'border-emerald-500 text-emerald-500 shadow-emerald-500/30'}`}>
            {isDrone ? <Compass className="w-4 h-4" /> : <User className="w-4 h-4" />}
          </div>
          <div className={`absolute -top-5 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold whitespace-nowrap shadow-sm border ${isDrone ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
            {selectedTask.truck_id} · {selectedTask.driver.name}
          </div>
        </div>
      </div>

      <div className="absolute bottom-4 left-4 z-20 w-72 backdrop-blur-md border rounded-lg p-3 shadow-sm bg-white/95 border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-2">
            <span className={`w-2 h-2 rounded-full animate-pulse ${isDrone ? 'bg-cyan-500' : 'bg-emerald-500'}`} />
            <span className="font-bold text-[11px] font-mono text-slate-800">{selectedTask.truck_id} ({isDrone ? '无人机' : '巡检组'})</span>
          </div>
          <span className={`text-[9px] font-bold px-2 py-0.5 rounded border ${selectedTask.line_direction === 'Upbound' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-purple-50 text-purple-700 border-purple-200'}`}>
            K{Math.floor(km)}+{String(Math.round((km % 1) * 1000)).padStart(3, '0')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <div className="p-2 rounded border bg-slate-50 border-slate-200">
            <p className="text-[9px] font-bold uppercase tracking-wider mb-0.5 text-slate-500">{isDrone ? '续航电池' : '设备电量'}</p>
            <p className="font-bold font-mono text-sm text-emerald-600">{selectedTask.fuel_percent}%</p>
          </div>
          <div className="p-2 rounded border bg-slate-50 border-slate-200">
            <p className="text-[9px] font-bold uppercase tracking-wider mb-0.5 text-slate-500">巡检速度</p>
            <p className="font-bold font-mono text-sm text-slate-800">{selectedTask.speed_kmh} km/h</p>
          </div>
          <div className="p-2 rounded border bg-slate-50 border-slate-200">
            <p className="text-[9px] font-bold uppercase tracking-wider mb-0.5 text-slate-500">轨温 / 环境</p>
            <p className="text-[#0066ff] font-bold font-mono text-sm">{selectedTask.temperature_c}°C</p>
          </div>
          <div className="p-2 rounded border bg-slate-50 border-slate-200">
            <p className="text-[9px] font-bold uppercase tracking-wider mb-0.5 text-slate-500">通信链路</p>
            <p className="font-semibold text-[10px] truncate text-cyan-600">{selectedTask.signal_quality || '5G 优'}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
