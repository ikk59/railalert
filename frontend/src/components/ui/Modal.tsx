import type { ReactNode } from "react";
import { X } from "lucide-react";

interface Props {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}

export default function Modal({ title, open, onClose, children, footer, width = 520 }: Props) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        className="bg-[#1c2d4a] border border-[#2e4470] max-h-[85vh] flex flex-col w-full mx-4"
        style={{ borderRadius: 4, maxWidth: width }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between px-4 py-2.5 border-b border-[#2e4470] bg-[#1a2f50]/70">
          <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#e5e7eb]">
            {title}
          </h2>
          <button
            onClick={onClose}
            className="p-1 text-[#64748b] hover:text-[#e5e7eb] transition-colors"
            aria-label="关闭"
          >
            <X size={14} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4 min-h-0">{children}</div>
        {footer && (
          <footer className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#2e4470]">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
