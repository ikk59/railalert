import type { ReactNode } from "react";

interface Props {
  title: string;
  code?: string;
  right?: ReactNode;
  className?: string;
  children: ReactNode;
}

export default function Panel({
  title,
  code,
  right,
  className = "",
  children,
}: Props) {
  return (
    <section
      className={`flex flex-col bg-white border border-[#e2e8f0] shadow-[0_1px_3px_rgba(0,0,0,0.02)] ${className}`}
      style={{ borderRadius: 8 }}
    >
      <header className="flex items-center justify-between px-3 py-2 border-b border-[#f1f5f9] bg-[#f8fafc]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#0066ff] font-mono text-xs select-none">+</span>
          <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#0f172a] truncate">
            {title}
          </h2>
          {code && (
            <span className="font-mono text-[13px] text-[#64748b] tracking-wider truncate">
              [{code}]
            </span>
          )}
        </div>
        {right && (
          <div className="flex items-center gap-2 text-[13px] font-mono text-[#475569] uppercase tracking-wider">
            {right}
          </div>
        )}
      </header>
      <div className="flex-1 p-3 overflow-hidden flex flex-col min-h-0">{children}</div>
    </section>
  );
}
