interface Props {
  label: string;
  code: string;
  value: string | number;
  unit?: string;
  tone?: "cyan" | "emerald" | "amber" | "red";
}

const toneText: Record<string, string> = {
  cyan: "#06b6d4",
  emerald: "#10b981",
  amber: "#f59e0b",
  red: "#ef4444",
};

export default function KpiCard({ label, code, value, unit, tone = "cyan" }: Props) {
  const color = toneText[tone];
  return (
    <div className="flex flex-col bg-[#1c2d4a]/80 border border-[#2e4470] p-3" style={{ borderRadius: 4 }}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748b]">
          {code}
        </span>
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="font-display font-semibold tabular-nums text-2xl" style={{ color }}>
          {value}
        </span>
        {unit && <span className="font-mono text-xs text-[#9ca3af]">{unit}</span>}
      </div>
      <div className="mt-1 text-xs text-[#9ca3af] tracking-wide">{label}</div>
    </div>
  );
}