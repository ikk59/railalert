import { useState } from "react";
import { Wrench, ChevronDown, ChevronRight } from "lucide-react";
import type { ToolCallRecord } from "@/types/railway";

interface Props {
  toolCalls: ToolCallRecord[];
}

export default function ToolCallsDisplay({ toolCalls }: Props) {
  const [expanded, setExpanded] = useState(true);
  const [detailIdx, setDetailIdx] = useState<number | null>(0);
  return (
    <div className="mt-2 border-t border-[#2e4470] pt-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 font-mono text-[10px] text-[#f59e0b] hover:text-[#fbbf24]"
      >
        {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        <Wrench size={10} />
        工具调用链 ({toolCalls.length})
      </button>
      {expanded && (
        <div className="relative mt-2 ml-[7px]">
          <div className="absolute left-0 top-1 bottom-1 w-px bg-[#f59e0b]/25" />
          <div className="space-y-1.5">
            {toolCalls.map((tc, i) => (
              <div key={i} className="relative pl-5">
                <span className="absolute left-[-7px] top-[3px] w-[15px] h-[15px] rounded-full bg-[#1a2f50] border border-[#f59e0b]/50 flex items-center justify-center text-[8px] font-bold text-[#f59e0b]">
                  {i + 1}
                </span>
                <button
                  onClick={() => setDetailIdx(detailIdx === i ? null : i)}
                  className="flex items-center gap-1.5 font-mono text-[10px] w-full text-left group"
                >
                  <span className="text-[#f59e0b] group-hover:text-[#fbbf24]">{tc.name}</span>
                  <span className="text-[#64748b] text-[8px] ml-auto shrink-0">
                    {detailIdx === i ? <ChevronDown size={8} /> : <ChevronRight size={8} />}
                  </span>
                </button>
                {detailIdx === i && (
                  <div className="mt-1 bg-[#152238] p-2 font-mono text-[9px]" style={{ borderRadius: 2 }}>
                    <div className="text-[#64748b] mb-1">
                      <span className="text-[#9ca3af]">args: </span>
                      {JSON.stringify(tc.args)}
                    </div>
                    <div className="text-[#9ca3af] whitespace-pre-wrap break-all">
                      <span className="text-[#64748b]">result: </span>
                      {typeof tc.result === "string" ? tc.result.slice(0, 300) : JSON.stringify(tc.result, null, 2).slice(0, 300)}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
