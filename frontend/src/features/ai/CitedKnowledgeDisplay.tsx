import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { CitedKnowledge } from "@/types/railway";

interface Props {
  items: CitedKnowledge[];
}

export default function CitedKnowledgeDisplay({ items }: Props) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="mt-2 border-t border-[#2e4470] pt-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 font-mono text-[10px] text-[#06b6d4] hover:text-[#22d3ee]"
      >
        {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        引用知识 ({items.length})
      </button>
      {expanded && (
        <div className="mt-1 flex flex-col gap-1">
          {items.map((item, i) => (
            <div key={i} className="bg-[#152238] p-1.5 font-mono text-[9px]" style={{ borderRadius: 2 }}>
              <div className="text-[#9ca3af]">{item.text}</div>
              <div className="mt-0.5 text-[#64748b]">
                {item.category} | 相似度: {(item.score * 100).toFixed(0)}% | {item.source}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
