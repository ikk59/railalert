import { useState } from "react";
import {
  CheckCircle2,
  Sparkles,
  Zap,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { AgentSuggestion } from "../types";

interface RightDetailPanelProps {
  suggestions: AgentSuggestion[];
  onApplySuggestion: (id: string) => void;
  onDismissSuggestion: (id: string) => void;
}

export const RightDetailPanel: React.FC<RightDetailPanelProps> = ({
  suggestions,
  onApplySuggestion,
  onDismissSuggestion,
}) => {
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

  return (
    <aside className="w-80 bg-white border-l border-slate-200 flex flex-col h-full z-20 shrink-0 font-sans select-none">
      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200">
        <span className="font-extrabold text-xs text-slate-800 flex items-center space-x-1.5">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <span>Multi-Agent 实时研判建议</span>
        </span>
      </div>

      <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5">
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
    </aside>
  );
};
