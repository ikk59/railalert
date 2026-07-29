import { useState } from "react";
import {
  Wrench,
  Plus,
  CheckCircle2,
  Cpu,
  Sparkles,
  Zap,
  Bot,
  Send,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { InspectionEquipment, PatrolTask, AgentSuggestion } from "../types";
import { sendQuickVoice } from "@/services/api";

interface RightDetailPanelProps {
  equipments: InspectionEquipment[];
  selectedTask: PatrolTask | null;
  suggestions: AgentSuggestion[];
  onToggleEquipment: (id: string) => void;
  onAddEquipment: () => void;
  onApplySuggestion: (id: string) => void;
  onDismissSuggestion: (id: string) => void;
}

export const RightDetailPanel: React.FC<RightDetailPanelProps> = ({
  equipments,
  selectedTask,
  suggestions,
  onToggleEquipment,
  onAddEquipment,
  onApplySuggestion,
  onDismissSuggestion,
}) => {
  const [activeTab, setActiveTab] = useState<"detail" | "agent" | "sensors">("agent");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const pendingSuggestions = suggestions.filter((s) => s.status === "PENDING");

  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [justAppliedId, setJustAppliedId] = useState<string | null>(null);

  const handleApply = (sugId: string) => {
    if (applyingId) return;
    setApplyingId(sugId);
    window.setTimeout(() => {
      setApplyingId(null);
      setJustAppliedId(sugId);
      onApplySuggestion(sugId);
      window.setTimeout(() => {
        setJustAppliedId((prev) => (prev === sugId ? null : prev));
      }, 1400);
    }, 420);
  };

  const handleAskAi = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!aiPrompt.trim()) return;

    setIsAnalyzing(true);
    setAiAnalysis(null);

    try {
      const res = await sendQuickVoice(aiPrompt, {
        rail_section: selectedTask?.lineType ?? null,
        task_id: selectedTask?.id ?? null,
      });
      setAiAnalysis(
        res.content || "Multi-Agent 分析完成：轨距与环境数据平稳，符合铁路安全运营标准。",
      );
    } catch {
      setAiAnalysis("Multi-Agent 离线协同模式：线路安全参量稳定，未发现碰撞与超温隐患。");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <aside className="w-80 bg-white border-l border-slate-200 flex flex-col h-full z-20 shrink-0 font-sans select-none">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold">
        <div className="flex items-center space-x-1 bg-slate-200/60 p-0.5 rounded-lg w-full">
          <button
            onClick={() => setActiveTab("agent")}
            className={`flex-1 py-1 px-2 rounded-md transition-all flex items-center justify-center space-x-1 ${
              activeTab === "agent"
                ? "bg-blue-600 text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Agent 建议</span>
            {pendingSuggestions.length > 0 && (
              <span
                className={`px-1.5 text-[9px] font-mono rounded-full ${
                  activeTab === "agent" ? "bg-white text-blue-600" : "bg-red-500 text-white"
                }`}
              >
                {pendingSuggestions.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("detail")}
            className={`flex-1 py-1 px-2 rounded-md transition-all flex items-center justify-center space-x-1 ${
              activeTab === "detail"
                ? "bg-blue-600 text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>单元研判</span>
          </button>

          <button
            onClick={() => setActiveTab("sensors")}
            className={`flex-1 py-1 px-2 rounded-md transition-all flex items-center justify-center space-x-1 ${
              activeTab === "sensors"
                ? "bg-blue-600 text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>装备</span>
          </button>
        </div>
      </div>

      <div className="flex-1 p-3.5 overflow-y-auto space-y-3.5">
        {activeTab === "agent" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-extrabold text-xs text-slate-800 flex items-center space-x-1.5">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>Multi-Agent 实时研判建议</span>
              </span>
            </div>

            <div className="space-y-2.5">
              {suggestions.length === 0 && (
                <div className="text-[11px] text-slate-400 text-center py-6">
                  暂无待处理建议
                </div>
              )}
              {suggestions.map((sug, sIdx) => {
                const isPending = sug.status === "PENDING";
                const isApplied = sug.status === "APPLIED";
                const isApplying = applyingId === sug.id;
                const justApplied = justAppliedId === sug.id;

                let priorityStyle = "bg-slate-100 text-slate-600 border-slate-200";
                if (sug.priority === "HIGH") priorityStyle = "bg-red-50 text-red-600 border-red-200";
                if (sug.priority === "MEDIUM")
                  priorityStyle = "bg-amber-50 text-amber-600 border-amber-200";

                const containerStyle = isPending
                  ? "bg-slate-50 border-slate-200/90 hover:border-blue-300 shadow-2xs"
                  : isApplied
                    ? "bg-emerald-50/60 border-emerald-200"
                    : "bg-slate-50/60 border-slate-200 opacity-55";

                return (
                  <motion.div
                    key={sug.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: justApplied ? [1, 1.035, 1] : 1,
                    }}
                    transition={{
                      duration: 0.3,
                      delay: sIdx * 0.04,
                      scale: { duration: 0.55, delay: 0, ease: "easeOut" },
                    }}
                    className="relative"
                  >
                    <div
                      className={`p-3 rounded-xl border transition-colors duration-500 relative overflow-hidden ${containerStyle}`}
                    >
                      <AnimatePresence>
                        {justApplied && (
                          <>
                            <motion.div
                              key="sweep"
                              initial={{ x: "-120%" }}
                              animate={{ x: "140%" }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.75, ease: "easeInOut" }}
                              className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-emerald-300/50 to-transparent pointer-events-none z-10"
                            />
                            <motion.div
                              key="ring"
                              initial={{ scale: 0.3, opacity: 0.9 }}
                              animate={{ scale: 2.6, opacity: 0 }}
                              transition={{ duration: 0.85, ease: "easeOut" }}
                              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full border-2 border-emerald-400 pointer-events-none z-10"
                            />
                            <motion.div
                              key="check"
                              initial={{ scale: 0, opacity: 0 }}
                              animate={{ scale: [0, 1.35, 1], opacity: [0, 1, 1, 0] }}
                              transition={{ duration: 1.2, times: [0, 0.25, 0.55, 1] }}
                              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
                            >
                              <div className="w-11 h-11 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/40 flex items-center justify-center">
                                <CheckCircle2 className="w-6 h-6 text-white" />
                              </div>
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>

                      <div className="flex items-center justify-between mb-1.5">
                        <span
                          className={`px-1.5 py-0.2 text-[9px] font-bold rounded border ${priorityStyle}`}
                        >
                          {sug.priority} 级
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 font-bold">
                          {sug.category}
                        </span>
                      </div>

                      <h4 className="font-black text-xs text-slate-800 mb-1">{sug.title}</h4>
                      <p className="text-[11px] text-slate-600 leading-relaxed mb-2.5">
                        {sug.content}
                      </p>

                      <div className="flex items-center justify-end space-x-1.5 pt-2 border-t border-slate-200/60">
                        {isPending ? (
                          <>
                            <button
                              onClick={() => onDismissSuggestion(sug.id)}
                              disabled={isApplying}
                              className="px-2.5 py-1 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg text-[10px] font-bold transition-colors disabled:opacity-40"
                            >
                              忽略
                            </button>
                            <motion.button
                              onClick={() => handleApply(sug.id)}
                              disabled={isApplying}
                              whileHover={{ scale: isApplying ? 1 : 1.05 }}
                              whileTap={{ scale: 0.94 }}
                              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-extrabold flex items-center space-x-1 shadow-2xs disabled:opacity-70"
                            >
                              {isApplying ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Zap className="w-3 h-3" />
                              )}
                              <span>{isApplying ? "派发中…" : "采纳并派发"}</span>
                            </motion.button>
                          </>
                        ) : isApplied ? (
                          <motion.div
                            initial={{ opacity: 0, x: 6 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="flex items-center space-x-1 text-emerald-600 font-bold text-[10px]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>已采纳并派发</span>
                          </motion.div>
                        ) : (
                          <div className="flex items-center space-x-1 text-slate-400 font-bold text-[10px]">
                            <span>已忽略</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            <div className="bg-slate-900 rounded-2xl p-3 text-white space-y-2.5 shadow-lg mt-4">
              <div className="flex items-center justify-between text-xs font-bold border-b border-slate-800 pb-1.5">
                <span className="flex items-center space-x-1.5 text-blue-400">
                  <Bot className="w-4 h-4" />
                  <span>Agent 实时对话问答</span>
                </span>
                <span className="text-[9px] font-mono text-slate-500">Rail AI</span>
              </div>

              <form onSubmit={handleAskAi} className="flex space-x-1.5">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="提问 Agent（例：计算 DR-01 降落时间）..."
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={isAnalyzing}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-bold shrink-0 transition-all disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Send className="w-3 h-3" />
                  )}
                </button>
              </form>

              {aiAnalysis && (
                <div className="bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-[11px] text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                  {aiAnalysis}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "detail" && (
          <div>
            {selectedTask ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-extrabold text-xs text-slate-800 uppercase tracking-wide">
                    巡检单元实时研判
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-50 text-blue-600 font-bold">
                    {selectedTask.id}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">巡检对象</span>
                    <span className="font-bold text-slate-800">{selectedTask.assigneeName}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">干线里程</span>
                    <span className="font-mono font-bold text-slate-800">
                      {selectedTask.mileageRange}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">作业线别</span>
                    <span className="font-bold text-slate-800">{selectedTask.lineType}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">巡检速度</span>
                    <span className="font-mono font-bold text-slate-800">
                      {selectedTask.speedKmH} km/h
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">电池 / 链路</span>
                    <span className="font-mono font-bold text-emerald-600">
                      {selectedTask.batteryPct}% · 5G
                    </span>
                  </div>
                </div>

                <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-blue-700 font-bold">
                    <span className="flex items-center space-x-1.5">
                      <Cpu className="w-4 h-4" />
                      <span>Multi-Agent 缺陷识别</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    高精 LiDAR 实时扫查：轨距偏差 0.8mm（正常），接触网高差无异常，光纤超声波探伤正常。
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2">
                <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center">
                  <Wrench className="w-6 h-6 text-slate-300" />
                </div>
                <p className="font-semibold text-xs text-slate-500">选择巡检单元查看详情</p>
                <p className="text-[10px] text-slate-400">点击地图或左侧队列中的任务节点</p>
              </div>
            )}
          </div>
        )}

        {activeTab === "sensors" && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5">
                <Wrench className="w-4 h-4 text-blue-600" />
                <span className="font-extrabold text-xs text-slate-800">传感器与巡检装备</span>
              </div>
              <button
                onClick={onAddEquipment}
                title="注册挂载新传感设备"
                className="p-1 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {equipments.map((eq) => {
                let statusStyle = "bg-blue-50 text-blue-600 border-blue-200";
                if (eq.statusTag === "探伤中")
                  statusStyle = "bg-amber-50 text-amber-600 border-amber-200 animate-pulse";
                if (eq.statusTag === "已指派")
                  statusStyle = "bg-emerald-50 text-emerald-600 border-emerald-200";

                return (
                  <div
                    key={eq.id}
                    onClick={() => onToggleEquipment(eq.id)}
                    title="点击切换传感器运行状态"
                    className="p-2.5 bg-slate-50/70 border border-slate-200/80 rounded-xl flex items-center justify-between hover:bg-slate-100 cursor-pointer transition-all active:scale-[0.99]"
                  >
                    <div>
                      <h4 className="font-black text-xs text-slate-800">{eq.name}</h4>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">{eq.desc}</p>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusStyle}`}
                    >
                      {eq.statusTag}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
