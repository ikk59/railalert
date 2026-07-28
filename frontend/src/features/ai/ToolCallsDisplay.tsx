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
    <div className="mt-2 border-t border-[#e2e8f0] pt-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1 font-mono text-[13px] text-[#d97706] hover:text-[#eab308]"
      >
        {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        <Wrench size={10} />
        工具调用链 ({toolCalls.length})
      </button>
      {expanded && (
        <div className="relative mt-2 ml-[7px]">
          <div className="absolute left-0 top-1 bottom-1 w-px bg-[#d97706]/25" />
          <div className="space-y-1.5">
            {toolCalls.map((tc, i) => (
              <div key={i} className="relative pl-5">
                <span className="absolute left-[-7px] top-[3px] w-[15px] h-[15px] rounded-full bg-[#f8fafc] border border-[#d97706]/50 flex items-center justify-center text-[13px] font-bold text-[#d97706]">
                  {i + 1}
                </span>
                <button
                  onClick={() => setDetailIdx(detailIdx === i ? null : i)}
                  className="flex items-center gap-1.5 font-mono text-[13px] w-full text-left group"
                >
                  <span className="text-[#d97706] group-hover:text-[#eab308]">{tc.name}</span>
                  <span className="text-[#64748b] text-[13px] ml-auto shrink-0">
                    {detailIdx === i ? <ChevronDown size={8} /> : <ChevronRight size={8} />}
                  </span>
                </button>
                {detailIdx === i && (
                  <div className="mt-1 bg-[#e2e8f0] p-2 font-mono text-[13px]" style={{ borderRadius: 2 }}>
                    <div className="text-[#64748b] mb-1">
                      <span className="text-[#475569]">args: </span>
                      {JSON.stringify(tc.args)}
                    </div>
                    <div className="text-[#475569] whitespace-pre-wrap break-all">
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
