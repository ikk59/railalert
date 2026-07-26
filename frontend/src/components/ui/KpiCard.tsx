interface Props {
  label: string;
  code: string;
  value: string | number;
  unit?: string;
  tone?: "cyan" | "emerald" | "amber" | "red";
}

const toneText: Record<string, string> = {
  cyan: "#0066ff",
  emerald: "#059669",
  amber: "#d97706",
  red: "#dc2626",
};

export default function KpiCard({ label, code, value, unit, tone = "cyan" }: Props) {
  const color = toneText[tone];
  return (
    <div className="flex flex-col bg-white border border-[#e2e8f0] p-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)]" style={{ borderRadius: 8 }}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#64748b]">
          {code}
        </span>
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="font-mono font-semibold tabular-nums text-2xl" style={{ color }}>
          {value}
        </span>
        {unit && <span className="font-mono text-xs text-[#64748b]">{unit}</span>}
      </div>
      <div className="mt-1 text-xs text-[#475569] tracking-wide">{label}</div>
    </div>
  );
}
