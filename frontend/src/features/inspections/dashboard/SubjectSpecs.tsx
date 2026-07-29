import React from 'react';
import type { SubjectSpecsData } from '@/types/railway';
import { Check, FileCheck, Shield } from 'lucide-react';

interface SubjectSpecsProps {
  specs: SubjectSpecsData | null;
  subjectId: string | null;
  isLoading: boolean;
}

export const SubjectSpecsPanel: React.FC<SubjectSpecsProps> = ({ specs, subjectId, isLoading }) => {
  if (isLoading) {
    return (
      <div className="border-b border-[#e2e8f0] p-3 flex items-center justify-center h-1/2 bg-white">
        <span className="text-xs text-slate-400 font-mono">加载中...</span>
      </div>
    );
  }

  if (!specs || !subjectId) {
    return (
      <div className="border-b border-[#e2e8f0] p-3 flex items-center justify-center h-1/2 bg-white">
        <span className="text-xs text-slate-400 font-mono">选择巡检单元查看详情</span>
      </div>
    );
  }

  const isDrone = specs.unit_type === 'Drone' || subjectId.startsWith('DR');

  return (
    <div className="border-b border-[#e2e8f0] p-3 flex flex-col justify-between select-none overflow-hidden bg-white rounded-t-lg">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-mono font-bold text-xs tracking-wide text-slate-900">
          {subjectId} · {isDrone ? '巡查无人机' : '巡检工务组'}
        </h3>
        <span className={`text-[9px] font-bold font-mono px-2 py-0.5 rounded border uppercase tracking-wider ${
          isDrone
            ? 'bg-cyan-50 text-cyan-600 border-cyan-200'
            : 'bg-emerald-50 text-emerald-600 border-emerald-200'
        }`}>
          {isDrone ? 'AIRBORNE DRONE' : 'TRACK WORKER CREW'}
        </span>
      </div>

      <div className={`relative w-full h-24 flex items-center justify-center my-1 rounded-lg border p-2 ${
        'bg-slate-50 border-slate-200'
      }`}>
        {isDrone ? (
          <svg viewBox="0 0 400 200" className="w-full h-full" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="160" y="80" width="80" height="40" rx="10" fill="#ffffff" stroke="#06b6d4" strokeWidth="3" />
            <circle cx="200" cy="100" r="10" fill="#06b6d4" opacity="0.3" />
            <path d="M 190 100 L 210 100" stroke="#06b6d4" strokeWidth="2" />
            <line x1="160" y1="80" x2="80" y2="40" stroke="#06b6d4" strokeWidth="3" />
            <line x1="240" y1="80" x2="320" y2="40" stroke="#06b6d4" strokeWidth="3" />
            <line x1="160" y1="120" x2="80" y2="160" stroke="#06b6d4" strokeWidth="3" />
            <line x1="240" y1="120" x2="320" y2="160" stroke="#06b6d4" strokeWidth="3" />
            <circle cx="80" cy="40" r="22" stroke="#38bdf8" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="80" cy="40" r="4" fill="#38bdf8" />
            <circle cx="320" cy="40" r="22" stroke="#38bdf8" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="320" cy="40" r="4" fill="#38bdf8" />
            <circle cx="80" cy="160" r="22" stroke="#38bdf8" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="80" cy="160" r="4" fill="#38bdf8" />
            <circle cx="320" cy="160" r="22" stroke="#38bdf8" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="320" cy="160" r="4" fill="#38bdf8" />
            <circle cx="200" cy="130" r="12" fill="#06b6d4" stroke="#0e7490" strokeWidth="1.5" />
            <line x1="200" y1="142" x2="200" y2="180" stroke="#06b6d4" strokeWidth="2" strokeDasharray="3 3" />
            <path d="M 170 180 Q 200 195 230 180" stroke="#06b6d4" strokeWidth="2" fill="none" />
          </svg>
        ) : (
          <svg viewBox="0 0 400 200" className="w-full h-full" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="30" y1="160" x2="370" y2="160" stroke="#64748b" strokeWidth="4" />
            <line x1="30" y1="175" x2="370" y2="175" stroke="#64748b" strokeWidth="4" />
            <circle cx="120" cy="65" r="14" fill="#f59e0b" stroke="#f59e0b" />
            <path d="M 105 65 L 135 65" stroke="#ffffff" strokeWidth="3" />
            <rect x="108" y="85" width="24" height="40" rx="4" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
            <line x1="108" y1="100" x2="132" y2="100" stroke="#fbbf24" strokeWidth="3" />
            <line x1="112" y1="125" x2="112" y2="160" stroke="#334155" strokeWidth="4" />
            <line x1="128" y1="125" x2="128" y2="160" stroke="#334155" strokeWidth="4" />
            <rect x="180" y="110" width="60" height="35" rx="6" fill="#ffffff" stroke="#10b981" strokeWidth="2.5" />
            <circle cx="195" cy="160" r="10" fill="#334155" stroke="#10b981" strokeWidth="2" />
            <circle cx="225" cy="160" r="10" fill="#334155" stroke="#10b981" strokeWidth="2" />
            <line x1="190" y1="100" x2="210" y2="80" stroke="#10b981" strokeWidth="3" />
            <circle cx="270" cy="65" r="14" fill="#f59e0b" stroke="#f59e0b" />
            <path d="M 255 65 L 285 65" stroke="#ffffff" strokeWidth="3" />
            <rect x="258" y="85" width="24" height="40" rx="4" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
            <line x1="258" y1="100" x2="282" y2="100" stroke="#fbbf24" strokeWidth="3" />
            <line x1="262" y1="125" x2="262" y2="160" stroke="#334155" strokeWidth="4" />
            <line x1="278" y1="125" x2="278" y2="160" stroke="#334155" strokeWidth="4" />
          </svg>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5 my-2 text-[11px]">
        <div className="p-2 rounded border bg-slate-50 border-slate-200">
          <div className="flex items-center space-x-1 text-[10px] font-medium mb-0.5 text-slate-500">
            <span>装备重量</span>
          </div>
          <p className="font-bold font-mono text-sm text-slate-900">{specs.payload_kg} kg</p>
        </div>

        <div className="p-2 rounded border bg-slate-50 border-slate-200">
          <div className="flex items-center space-x-1 text-[10px] font-medium mb-0.5 text-slate-500">
            <span>覆盖半径</span>
          </div>
          <p className="font-bold font-mono text-sm text-slate-900">{specs.coverage_km} km</p>
        </div>

        <div className="p-2 rounded border bg-slate-50 border-slate-200">
          <div className="flex items-center space-x-1 text-[10px] font-medium mb-0.5 text-slate-500">
            <span>今日巡检</span>
          </div>
          <p className="font-bold font-mono text-sm text-slate-900">{specs.distance_today_km} km</p>
        </div>

        <div className="p-2 rounded border bg-slate-50 border-slate-200">
          <div className="flex items-center space-x-1 text-[10px] font-medium mb-0.5 text-slate-500">
            <span>任务进度</span>
          </div>
          <p className="text-[#0066ff] font-bold font-mono text-sm">{specs.utilization_percent}%</p>
        </div>
      </div>

      <div className="flex items-center space-x-2 pt-1 border-t border-slate-100">
        <button className="flex-1 flex items-center justify-center space-x-1 px-1.5 py-1.5 rounded border border-blue-200 bg-blue-50 text-blue-600 text-[10px] font-bold">
          <Shield className="w-3 h-3" />
          <span>天窗准许</span>
        </button>
        <button className="flex-1 flex items-center justify-center space-x-1 px-1.5 py-1.5 rounded bg-emerald-600 text-white text-[10px] font-bold shadow-xs">
          <Check className="w-3 h-3 stroke-[3]" />
          <span>探伤合格</span>
        </button>
        <button className="flex-1 flex items-center justify-center space-x-1 px-1.5 py-1.5 rounded bg-[#0066ff] text-white text-[10px] font-bold shadow-xs">
          <FileCheck className="w-3 h-3" />
          <span>安全上岗</span>
        </button>
      </div>
    </div>
  );
};
