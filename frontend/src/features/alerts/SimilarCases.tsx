import { useEffect, useState } from "react";
import { getSimilarCases } from "@/services/api";
import type { SimilarCase } from "@/services/api";
import { BookOpen } from "lucide-react";

export default function SimilarCases({ alarmId }: { alarmId: string }) {
  const [cases, setCases] = useState<SimilarCase[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSimilarCases(alarmId)
      .then((res) => {
        if (!cancelled) setCases(res.items);
      })
      .catch(() => {
        if (!cancelled) setCases([]);
      });
    return () => { cancelled = true; };
  }, [alarmId]);

  if (cases === null) {
    return (
      <div className="pt-2 border-t border-[#2e4470]">
        <div className="text-[#64748b] text-[10px] font-mono">[ 检索相似案例... ]</div>
      </div>
    );
  }

  if (cases.length === 0) return null;

  return (
    <div className="pt-2 border-t border-[#2e4470]">
      <div className="flex items-center gap-1.5 text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">
        <BookOpen size={12} />
        相似历史案例
      </div>
      <div className="space-y-1.5">
        {cases.map((c, i) => (
          <div key={c.source || i} className="flex items-center gap-2 bg-[#152238]/50 border border-[#2e4470] px-2 py-1.5">
            <span className="font-mono text-[10px] text-[#06b6d4] shrink-0">{c.source}</span>
            <span className="text-[11px] text-[#e5e7eb] truncate flex-1">{c.title || c.text}</span>
            <span className="font-mono text-[9px] text-[#f59e0b] shrink-0">{(c.score * 100).toFixed(0)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
