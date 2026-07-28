import type { InspectionRecommendation, SchedulingUrgency } from "@/types/railway";

interface Props {
  recommendations: InspectionRecommendation[];
  approvedIds: Set<string>;
  dismissedIds: Set<string>;
  onApprove: (rec: InspectionRecommendation) => void;
  onDismiss: (rec: InspectionRecommendation) => void;
}

const URGENCY_META: Record<SchedulingUrgency, { label: string; color: string }> = {
  high: { label: "优先", color: "#dc2626" },
  medium: { label: "关注", color: "#d97706" },
  low: { label: "常规", color: "#64748b" },
};

export default function SchedulingCards({
  recommendations,
  approvedIds,
  dismissedIds,
  onApprove,
  onDismiss,
}: Props) {
  if (recommendations.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {recommendations.map((rec) => {
        const meta = URGENCY_META[rec.urgency];
        const isApproved = approvedIds.has(rec.rail_section);
        const isDismissed = dismissedIds.has(rec.rail_section);
        const isInactive = isApproved || isDismissed;

        return (
          <div
            key={rec.rail_section}
            className="flex-1 min-w-[220px] border p-2.5 transition-colors"
            style={{
              borderRadius: 4,
              borderColor: isApproved ? "#059669" : "#e2e8f0",
              background: isDismissed ? "#f8fafc" : "#f1f5f9",
              opacity: isDismissed ? 0.5 : 1,
            }}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="font-mono text-[13px] tracking-wider text-[#0066ff]">
                  {rec.rail_section}
                </span>
              </span>
              <span
                className="font-mono text-[13px] px-1.5 py-0.5 rounded-sm"
                style={{ color: meta.color, background: `${meta.color}1a`, border: `1px solid ${meta.color}55` }}
              >
                {meta.label}
              </span>
            </div>
            <div className="mt-1.5 text-[13px] text-[#475569] leading-relaxed">{rec.reason}</div>
            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-[13px]">
                <LevelDot count={rec.level_breakdown["紧急告警"]} color="#dc2626" />
                <LevelDot count={rec.level_breakdown["重要告警"]} color="#ea580c" />
                <LevelDot count={rec.level_breakdown["一般告警"]} color="#eab308" />
              </div>
              <span className="text-[13px] font-mono" style={{ color: meta.color }}>
                {rec.suggested_action}
              </span>
            </div>

            {isApproved && (
              <div className="mt-2 text-[12px] font-mono text-[#059669]">✓ 已派出（临时调度）</div>
            )}
            {isDismissed && (
              <div className="mt-2 text-[12px] font-mono text-[#64748b]">已忽略</div>
            )}
            {!isInactive && (
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => onApprove(rec)}
                  className="px-2 py-1 text-[12px] font-mono text-white rounded transition-colors"
                  style={{ background: "#059669" }}
                >
                  ✓ 同意执行
                </button>
                <button
                  onClick={() => onDismiss(rec)}
                  className="px-2 py-1 text-[12px] font-mono text-[#64748b] rounded transition-colors"
                  style={{ background: "#e2e8f0" }}
                >
                  ✗ 忽略
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LevelDot({ count, color }: { count: number; color: string }) {
  return (
    <span className="flex items-center gap-1 text-[#475569]">
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {count}
    </span>
  );
}
