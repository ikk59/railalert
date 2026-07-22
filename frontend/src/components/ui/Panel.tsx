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
      className={`flex flex-col bg-[#1c2d4a]/80 border border-[#2e4470] ${className}`}
      style={{ borderRadius: 4 }}
    >
      <header className="flex items-center justify-between px-3 py-2 border-b border-[#2e4470] bg-[#1a2f50]/70">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#06b6d4] font-mono text-xs select-none">+</span>
          <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#e5e7eb] truncate">
            {title}
          </h2>
          {code && (
            <span className="font-mono text-[10px] text-[#64748b] tracking-wider truncate">
              [{code}]
            </span>
          )}
        </div>
        {right && (
          <div className="flex items-center gap-2 text-[10px] font-mono text-[#9ca3af] uppercase tracking-wider">
            {right}
          </div>
        )}
      </header>
      <div className="flex-1 p-3 overflow-hidden flex flex-col min-h-0">{children}</div>
    </section>
  );
}