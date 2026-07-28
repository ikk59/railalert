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
      <div className="pt-2 border-t border-[#e2e8f0]">
        <div className="text-[#64748b] text-[13px] font-mono">[ 检索相似案例... ]</div>
      </div>
    );
  }

  if (cases.length === 0) return null;

  return (
    <div className="pt-2 border-t border-[#e2e8f0]">
      <div className="flex items-center gap-1.5 text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2">
        <BookOpen size={12} />
        相似历史案例
      </div>
      <div className="space-y-1.5">
        {cases.map((c, i) => (
          <div key={c.source || i} className="flex items-center gap-2 bg-[#e2e8f0]/50 border border-[#e2e8f0] px-2 py-1.5">
            <span className="font-mono text-[13px] text-[#0066ff] shrink-0">{c.source}</span>
            <span className="text-[13px] text-[#0f172a] truncate flex-1">{c.title || c.text}</span>
            <span className="font-mono text-[13px] text-[#d97706] shrink-0">{Math.max(0, c.score * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
