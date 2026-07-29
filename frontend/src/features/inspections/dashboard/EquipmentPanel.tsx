import React from 'react';
import type { EquipmentItem } from '@/types/railway';
import { Wrench, Plus } from 'lucide-react';

interface EquipmentPanelProps {
  equipment: EquipmentItem[];
  isLoading: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  Loaded: '已挂载',
  Scanning: '探伤中',
  Assigned: '已指派',
  Pending: '待命中',
};

function getBadgeStyle(status: string): string {
  switch (status) {
    case 'Loaded':
      return 'bg-blue-50 text-blue-700 border border-blue-200';
    case 'Scanning':
      return 'bg-amber-50 text-amber-700 border border-amber-200';
    case 'Assigned':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'Pending':
      return 'bg-slate-100 text-slate-600 border border-slate-200';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export const EquipmentPanel: React.FC<EquipmentPanelProps> = ({ equipment, isLoading }) => {
  return (
    <div className="p-3 flex flex-col justify-between select-none overflow-hidden bg-white rounded-b-lg border border-t-0 border-[#e2e8f0]">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-bold text-xs uppercase tracking-wider flex items-center space-x-1.5 text-slate-800">
          <Wrench className="w-3.5 h-3.5 text-[#0066ff]" />
          <span>传感器与巡检装备</span>
        </h3>
        <button
          className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          title="添加巡检设备"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-1.5 overflow-y-auto pr-0.5 flex-1">
        {isLoading && (
          <div className="text-center text-xs text-slate-400 py-4 font-mono">加载中...</div>
        )}
        {equipment.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between p-2 rounded-lg border bg-slate-50 border-slate-200 hover:border-slate-300 transition-all"
          >
            <div>
              <p className="text-[11px] font-bold font-mono text-slate-900">{item.code}</p>
              <p className="text-[9px] text-slate-500">{item.label || item.type}</p>
            </div>
            <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${getBadgeStyle(item.status)}`}>
              {STATUS_LABEL[item.status] || item.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
