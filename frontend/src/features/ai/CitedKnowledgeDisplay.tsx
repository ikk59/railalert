import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { CitedKnowledge } from "@/types/railway";
import { CATEGORY_COLORS } from "@/features/knowledge/constants";

interface Props {
  items: CitedKnowledge[];
}

export default function CitedKnowledgeDisplay({ items }: Props) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="mt-2 border-t border-[#e2e8f0] pt-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 font-mono text-[13px] text-[#0066ff] hover:text-[#3b82f6]"
      >
        {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        引用知识 ({items.length})
      </button>
      {expanded && (
        <div className="mt-1 flex flex-col gap-1.5">
          {items.map((item, i) => {
            const color = CATEGORY_COLORS[item.category] ?? "#0066ff";
            const similarity = Math.max(0, item.score * 100).toFixed(0);
            return (
              <div
                key={i}
                className="bg-[#e2e8f0]/60 border border-[#e2e8f0] px-2 py-1.5"
                style={{ borderRadius: 2 }}
              >
                <div className="flex items-center gap-2">
                  <span className="w-0.5 self-stretch shrink-0" style={{ background: color }} />
                  <span className="font-mono text-[13px] font-semibold text-[#0f172a] truncate flex-1 min-w-0">
                    {item.title || item.source}
                  </span>
                  {item.full_category && (
                    <span
                      className="font-mono text-[11px] px-1.5 py-0.5 shrink-0"
                      style={{
                        color,
                        background: `${color}15`,
                        border: `1px solid ${color}40`,
                        borderRadius: 2,
                      }}
                    >
                      {item.full_category}
                    </span>
                  )}
                  <span className="font-mono text-[13px] text-[#0066ff] shrink-0">{item.source}</span>
                  <span className="font-mono text-[13px] text-[#d97706] shrink-0 tabular-nums">
                    {similarity}%
                  </span>
                </div>
                {item.text && (
                  <div className="mt-1 pl-2.5 text-[12px] text-[#64748b] leading-relaxed line-clamp-2">
                    {item.text}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
