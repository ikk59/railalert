import { X } from "lucide-react";
import Panel from "@/components/ui/Panel";
import type { Inspection } from "@/types/railway";

interface Props {
  task: Inspection;
  onClose: () => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  "高": "#dc2626",
  "中": "#d97706",
  "低": "#64748b",
};

export default function TaskDetailPanel({ task, onClose }: Props) {
  return (
    <Panel
      title="任务详情"
      code={task.id}
      className="self-start"
      right={
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-[#e2e8f0] transition-colors"
          aria-label="关闭"
        >
          <X size={14} className="text-[#64748b]" />
        </button>
      }
    >
      <div className="flex flex-col gap-4 text-xs">
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: PRIORITY_COLORS[task.priority] }}
          />
          <span className="font-mono text-sm font-semibold text-[#0f172a]">{task.title}</span>
        </div>

        <div>
          <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">基本信息</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Field label="任务 ID" value={task.id} />
            <Field label="线路区段" value={task.rail_section} />
            <Field label="巡检区域" value={task.area} />
            <Field label="执行人" value={`${task.assignee_type} · ${task.assignee_name}`} />
            <Field label="优先级" value={task.priority} tone={PRIORITY_COLORS[task.priority]} />
            <Field label="状态" value={task.status} />
          </div>
        </div>

        <div>
          <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">时间计划</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Field label="计划开始" value={task.planned_start} />
            <Field label="计划结束" value={task.planned_end} />
            <Field label="实际开始" value={task.actual_start || "未开始"} />
            <Field label="实际结束" value={task.actual_end || "进行中"} />
          </div>
        </div>

        {task.status === "执行中" && (
          <div>
            <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">执行进度</div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-2 bg-[#e2e8f0] rounded overflow-hidden">
                <div
                  className="h-full bg-[#0066ff] transition-all"
                  style={{ width: `${task.progress}%` }}
                />
              </div>
              <span className="font-mono text-[13px] text-[#0066ff]">{task.progress}%</span>
            </div>
          </div>
        )}

        {task.result && (
          <div>
            <div className="text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">执行结果</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 mb-2">
              <Field label="发现问题数" value={task.result.issues_found.toString()} />
              <Field label="拍摄照片数" value={task.result.images_count.toString()} />
            </div>
            <div className="bg-[#f8fafc] border border-[#e2e8f0] p-2 font-mono text-[13px] text-[#475569] leading-relaxed" style={{ borderRadius: 4 }}>
              {task.result.description}
            </div>
          </div>
        )}

        <div className="text-[13px] font-mono text-[#64748b]">
          创建于 {task.created_at}
        </div>
      </div>
    </Panel>
  );
}

function Field({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[#64748b] text-[13px] uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-mono text-[13px]" style={{ color: tone ?? "#0f172a" }}>{value}</div>
    </div>
  );
}
