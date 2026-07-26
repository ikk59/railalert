interface Props {
  title: string;
  code: string;
  count?: string;
}

export default function PageHeader({ title, code, count }: Props) {
  return (
    <div className="flex items-end justify-between mb-4">
      <div>
        <div className="font-mono text-[11px] uppercase tracking-[0.25em] text-[#64748b]">
          {code}
        </div>
        <h1 className="font-display text-xl font-bold tracking-wide text-[#0f172a] mt-1">
          {title}
        </h1>
      </div>
      <div className="font-mono text-xs text-[#475569] uppercase tracking-wider">
        {count}
      </div>
    </div>
  );
}
