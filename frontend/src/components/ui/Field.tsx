interface Props {
  label: string;
  value: string;
  tone?: string;
}

export default function Field({ label, value, tone }: Props) {
  return (
    <div>
      <div className="text-[#64748b] text-[10px] uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-mono text-[11px]" style={{ color: tone ?? "#e5e7eb" }}>{value || "—"}</div>
    </div>
  );
}
