import ReactMarkdown from "react-markdown";
import { X, CheckSquare, Square, FileDown } from "lucide-react";
import type { ChatRole } from "@/types/railway";
import { ROLE_COLORS } from "./constants";

interface Props {
  conversations: { id: string; role: string; title: string }[];
  roles: ChatRole[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onGenerate: () => void;
  onDownload: () => void;
  onClose: () => void;
  exportContent: string | null;
  exportFilename: string;
  isExporting: boolean;
}

export default function ExportDialog({
  conversations,
  roles,
  selectedIds,
  onToggle,
  onGenerate,
  onDownload,
  onClose,
  exportContent,
  exportFilename,
  isExporting,
}: Props) {
  const getRoleName = (roleKey: string) => roles.find((r) => r.key === roleKey)?.name || roleKey;
  const getRoleColor = (roleKey: string) => ROLE_COLORS[roleKey] || "#64748b";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="w-[600px] max-h-[80vh] bg-[#ffffff] border border-[#e2e8f0] flex flex-col"
        style={{ borderRadius: 6 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#e2e8f0]">
          <span className="font-mono text-sm text-[#0f172a]">导出分析报告</span>
          <button onClick={onClose} className="text-[#64748b] hover:text-[#dc2626]">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {!exportContent ? (
            <>
              <div className="font-mono text-[13px] text-[#64748b] uppercase tracking-wider mb-2">
                选择要汇总的对话
              </div>
              <div className="flex flex-col gap-1">
                {conversations.map((conv) => {
                  const isSelected = selectedIds.has(conv.id);
                  const color = getRoleColor(conv.role);
                  return (
                    <div
                      key={conv.id}
                      onClick={() => onToggle(conv.id)}
                      className={`flex items-center gap-2 px-2 py-2 cursor-pointer transition-colors ${
                        isSelected ? "bg-[#0066ff]/10 border border-[#0066ff]/40" : "border border-transparent hover:bg-[#f1f5f9]"
                      }`}
                      style={{ borderRadius: 3 }}
                    >
                      {isSelected ? (
                        <CheckSquare size={14} className="text-[#0066ff] flex-shrink-0" />
                      ) : (
                        <Square size={14} className="text-[#64748b] flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-mono text-[13px] text-[#0f172a] truncate">{conv.title}</div>
                      </div>
                      <span
                        className="font-mono text-[13px] px-1 py-px flex-shrink-0"
                        style={{ color, background: `${color}15`, borderRadius: 2 }}
                      >
                        {getRoleName(conv.role)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  onClick={onGenerate}
                  disabled={selectedIds.size === 0 || isExporting}
                  className="px-4 py-2 font-mono text-[13px] border border-[#0066ff] bg-[#0066ff]/15 text-[#0066ff] hover:bg-[#0066ff]/25 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ borderRadius: 3 }}
                >
                  {isExporting ? "生成中..." : `生成报告 (${selectedIds.size})`}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[13px] text-[#64748b] uppercase tracking-wider">报告预览</span>
                <span className="font-mono text-[13px] text-[#64748b]">{exportFilename}</span>
              </div>
              <div className="bg-[#e2e8f0] border border-[#e2e8f0] p-3 overflow-y-auto max-h-[400px] prose-content text-xs text-[#475569] leading-relaxed" style={{ borderRadius: 4 }}>
                <ReactMarkdown>{exportContent}</ReactMarkdown>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={onDownload}
                  className="flex items-center gap-1 px-4 py-2 font-mono text-[13px] border border-[#0066ff] bg-[#0066ff]/15 text-[#0066ff] hover:bg-[#0066ff]/25 transition-colors"
                  style={{ borderRadius: 3 }}
                >
                  <FileDown size={12} /> 下载 .md
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
