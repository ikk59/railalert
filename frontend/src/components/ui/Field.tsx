interface Props {
  label: string;
  value: string;
  tone?: string;
  hideEmpty?: boolean;
}

export default function Field({ label, value, tone, hideEmpty }: Props) {
  if (hideEmpty && !value) return null;
  return (
    <div>
      <div className="text-[#64748b] text-[13px] uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-mono text-[13px]" style={{ color: tone ?? "#0f172a" }}>{value || "—"}</div>
    </div>
  );
}
