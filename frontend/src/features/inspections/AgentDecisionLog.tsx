import { useMemo, useState } from "react";
import type { InspectionRecommendation, SchedulingUrgency } from "@/types/railway";

interface Props {
  recommendations: InspectionRecommendation[];
}

const URGENCY_META: Record<SchedulingUrgency, { label: string; color: string }> = {
  high: { label: "优先", color: "#dc2626" },
  medium: { label: "关注", color: "#d97706" },
  low: { label: "常规", color: "#64748b" },
};

const COVERAGE_PREFIX: Record<string, string> = {
  covered: "🔄",
  ok: "✅",
  stale: "⏰",
  none: "🔍",
};

const MAX_VISIBLE = 5;

export default function AgentDecisionLog({ recommendations }: Props) {
  const [expanded, setExpanded] = useState(false);

  const entries = useMemo(() => {
    return recommendations.map((rec) => {
      const emoji = COVERAGE_PREFIX[rec.coverage] || "📋";
      const urgencyMeta = URGENCY_META[rec.urgency];
      return {
        key: rec.rail_section,
        text: `${emoji} ${rec.rail_section}：${rec.reason}`,
        urgencyLabel: urgencyMeta.label,
        urgencyColor: urgencyMeta.color,
      };
    });
  }, [recommendations]);

  if (entries.length === 0) return null;

  const visible = expanded ? entries : entries.slice(0, MAX_VISIBLE);
  const hasMore = entries.length > MAX_VISIBLE;

  return (
    <div className="flex flex-col gap-2 mb-3">
      <div className="flex flex-wrap gap-2">
        {visible.map((entry) => (
          <div
            key={entry.key}
            className="flex items-center gap-2 px-3 py-2 border-l-2"
            style={{
              background: "#f8fafc",
              borderLeftColor: "#0066ff",
              borderRadius: 4,
            }}
          >
            <span className="text-[13px] text-[#0f172a] leading-relaxed">{entry.text}</span>
            <span
              className="font-mono text-[11px] px-1.5 py-0.5 rounded-sm whitespace-nowrap"
              style={{
                color: entry.urgencyColor,
                background: `${entry.urgencyColor}1a`,
                border: `1px solid ${entry.urgencyColor}55`,
              }}
            >
              {entry.urgencyLabel}
            </span>
          </div>
        ))}
      </div>
      {hasMore && !expanded && (
        <button
          onClick={() => setExpanded(true)}
          className="self-start text-[12px] font-mono text-[#0066ff] hover:underline"
        >
          展开更多（{entries.length - MAX_VISIBLE} 条）
        </button>
      )}
    </div>
  );
}
