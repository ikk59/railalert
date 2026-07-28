import { useEffect, useState } from "react";
import { getRelatedAlerts } from "@/services/api";
import type { RelatedAlert } from "@/services/api";
import { BookOpen, ChevronDown, ChevronRight } from "lucide-react";
import { LEVEL_COLORS } from "@/types/railway";

const ACTION_LABEL: Record<string, string> = {
  confirm: "确认",
  ignore: "忽略",
  escalate: "升级",
};

export default function RelatedAlerts({ knowledgeId }: { knowledgeId: string }) {
  const [items, setItems] = useState<RelatedAlert[] | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getRelatedAlerts(knowledgeId)
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [knowledgeId]);

  if (items === null) {
    return (
      <div className="pt-2 border-t border-[#e2e8f0]">
        <div className="text-[#64748b] text-[13px] font-mono">[ 检索关联告警... ]</div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="pt-2 border-t border-[#e2e8f0]">
        <div className="text-[#64748b] text-[13px] font-mono">[ 暂无告警引用过此条目 ]</div>
      </div>
    );
  }

  return (
    <div className="pt-2 border-t border-[#e2e8f0]">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-[#0066ff] font-mono text-[13px] uppercase tracking-wider mb-2"
      >
        <BookOpen size={12} />
        关联告警
        <span className="text-[#64748b] normal-case tracking-normal">({items.length})</span>
        {expanded
          ? <ChevronDown size={10} className="ml-1 text-[#64748b]" />
          : <ChevronRight size={10} className="ml-1 text-[#64748b]" />
        }
      </button>
      {expanded && (
        <div className="space-y-1.5">
          {items.map((a) => {
            const levelColor = LEVEL_COLORS[a.alarm_level]?.text ?? "#64748b";
            return (
              <div
                key={a.alarm_id}
                className="flex items-center gap-2 bg-[#e2e8f0]/50 border border-[#e2e8f0] px-2 py-1.5"
                style={{ borderRadius: 2 }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: levelColor }}
                />
                <span className="font-mono text-[13px] text-[#0066ff] shrink-0">{a.alarm_id}</span>
                <span
                  className="font-mono text-[13px] shrink-0"
                  style={{ color: levelColor }}
                >
                  {a.alarm_level}
                </span>
                <span className="text-[13px] text-[#0f172a] truncate flex-1 min-w-0">
                  {a.device_name} · {a.install_position || "—"}
                </span>
                {a.action && (
                  <span className="font-mono text-[13px] text-[#475569] shrink-0">
                    {ACTION_LABEL[a.action] ?? a.action}
                  </span>
                )}
                {a.confidence != null && (
                  <span className="font-mono text-[13px] text-[#d97706] shrink-0 tabular-nums">
                    {(a.confidence * 100).toFixed(0)}%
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
