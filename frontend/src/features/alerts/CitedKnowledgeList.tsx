import { useEffect, useState } from "react";
import { getCitedKnowledge } from "@/services/api";
import type { CitedKnowledgeEntry } from "@/services/api";
import { BookMarked, ChevronDown, ChevronRight } from "lucide-react";
import { CATEGORY_COLORS } from "@/features/knowledge/constants";

export default function CitedKnowledgeList({ alarmId }: { alarmId: string }) {
  const [items, setItems] = useState<CitedKnowledgeEntry[] | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getCitedKnowledge(alarmId)
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [alarmId]);

  if (items === null) {
    return (
      <div className="pt-2 border-t border-[#e2e8f0]">
        <div className="text-[#64748b] text-[13px] font-mono">[ 检索 Agent 引用知识... ]</div>
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="pt-2 border-t border-[#e2e8f0]">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2"
      >
        <BookMarked size={12} />
        Agent 引用知识
        <span className="text-[#64748b] normal-case tracking-normal">({items.length})</span>
        {expanded
          ? <ChevronDown size={10} className="ml-1 text-[#64748b]" />
          : <ChevronRight size={10} className="ml-1 text-[#64748b]" />
        }
      </button>
      {expanded && (
        <div className="space-y-1.5">
          {items.map((entry) => {
            const color = CATEGORY_COLORS[entry.category as keyof typeof CATEGORY_COLORS] ?? "#0066ff";
            return (
              <div
                key={entry.id}
                className="flex items-center gap-2 bg-[#e2e8f0]/50 border border-[#e2e8f0] px-2 py-1.5"
                style={{ borderRadius: 2 }}
              >
                <span
                  className="w-0.5 self-stretch shrink-0"
                  style={{ background: color }}
                />
                <span className="font-mono text-[13px] text-[#0f172a] truncate flex-1 min-w-0">
                  {entry.title}
                </span>
                <span className="font-mono text-[13px] text-[#0066ff] shrink-0">{entry.id}</span>
                {entry.reference_count > 0 && (
                  <span className="font-mono text-[13px] text-[#d97706] shrink-0">
                    引 {entry.reference_count}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
