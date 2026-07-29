import { useState } from "react";
import { X, Plus, ClipboardPlus } from "lucide-react";
import type { TrackLineType, PatrolRoleType } from "../types";

const WORKERS = ["李工", "王工", "赵工", "张工", "陈工", "刘工", "孙工", "周工"];
const DRONES = ["无人机-01", "无人机-02", "无人机-03"];

export interface NewTaskData {
  lineType: TrackLineType;
  roleType: PatrolRoleType;
  assigneeName: string;
  mileageRange: string;
  priority: string;
}

interface CreateTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateTask: (taskData: NewTaskData) => void;
}

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({
  isOpen,
  onClose,
  onCreateTask,
}) => {
  const [lineType, setLineType] = useState<TrackLineType>("上行线");
  const [roleType, setRoleType] = useState<PatrolRoleType>("DRONE");
  const [assigneeName, setAssigneeName] = useState(DRONES[0]);
  const [mileageRange, setMileageRange] = useState("K100+000 ~ K110+000");
  const [priority, setPriority] = useState("中");

  if (!isOpen) return null;

  const assigneeOptions = roleType === "DRONE" ? DRONES : WORKERS;

  const handleRoleChange = (next: PatrolRoleType) => {
    setRoleType(next);
    setAssigneeName(next === "DRONE" ? DRONES[0] : WORKERS[0]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateTask({ lineType, roleType, assigneeName, mileageRange, priority });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col select-none">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <ClipboardPlus className="w-5 h-5 text-blue-400" />
            <h3 className="font-extrabold text-sm tracking-wide">新建干线巡检任务</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs font-sans">
          <div className="space-y-1.5">
            <label className="font-extrabold text-slate-700">作业干线</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLineType("上行线")}
                className={`py-2 px-3 rounded-xl border font-extrabold transition-all ${
                  lineType === "上行线"
                    ? "bg-blue-50 border-blue-600 text-blue-700 shadow-2xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                上行线 (Blue)
              </button>
              <button
                type="button"
                onClick={() => setLineType("下行线")}
                className={`py-2 px-3 rounded-xl border font-extrabold transition-all ${
                  lineType === "下行线"
                    ? "bg-purple-50 border-purple-600 text-purple-700 shadow-2xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                下行线 (Purple)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-extrabold text-slate-700">巡检单元类型</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleRoleChange("DRONE")}
                className={`py-2 px-3 rounded-xl border font-extrabold transition-all ${
                  roleType === "DRONE"
                    ? "bg-blue-50 border-blue-600 text-blue-700 shadow-2xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                无人机编组
              </button>
              <button
                type="button"
                onClick={() => handleRoleChange("WORKER")}
                className={`py-2 px-3 rounded-xl border font-extrabold transition-all ${
                  roleType === "WORKER"
                    ? "bg-emerald-50 border-emerald-600 text-emerald-700 shadow-2xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                地面步巡工
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-extrabold text-slate-700">巡检人员 / 编号</label>
            <select
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-bold focus:outline-none focus:border-blue-600"
            >
              {assigneeOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-extrabold text-slate-700">里程区间</label>
            <input
              type="text"
              value={mileageRange}
              onChange={(e) => setMileageRange(e.target.value)}
              required
              placeholder="例：K100+000 ~ K110+000"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-mono font-bold focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-extrabold text-slate-700">优先级</label>
            <div className="grid grid-cols-3 gap-2">
              {["高", "中", "低"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`py-1.5 px-2 rounded-xl border font-extrabold transition-all ${
                    priority === p
                      ? "bg-amber-50 border-amber-600 text-amber-700 shadow-2xs"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end space-x-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-extrabold shadow-md shadow-blue-600/30 flex items-center space-x-1.5 transition-all active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>立即下发巡检工单</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
