import type { KnowledgeItem, DeviceItem, RepairItem, RegulationItem, CaseItem } from "@/types/railway";
import type { CategoryKey } from "./constants";

interface ColumnDef {
  key: string;
  label: string;
  render: (item: KnowledgeItem) => string;
  tone?: (item: KnowledgeItem) => string;
}

function getColumns(category: CategoryKey): ColumnDef[] {
  switch (category) {
    case "devices":
      return [
        { key: "id", label: "编号", render: (i) => (i as DeviceItem).id, tone: () => "#0066ff" },
        { key: "title", label: "名称", render: (i) => (i as DeviceItem).title },
        { key: "location", label: "位置", render: (i) => (i as DeviceItem).location ?? "", tone: () => "#475569" },
        { key: "model", label: "型号", render: (i) => (i as DeviceItem).model ?? "", tone: () => "#475569" },
        { key: "status", label: "状态", render: (i) => (i as DeviceItem).status, tone: (i) => ((i as DeviceItem).status === "正常" ? "#059669" : "#dc2626") },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#d97706" : "#64748b") },
      ];
    case "repairs":
      return [
        { key: "id", label: "编号", render: (i) => (i as RepairItem).id, tone: () => "#0066ff" },
        { key: "title", label: "维修内容", render: (i) => (i as RepairItem).title },
        { key: "location", label: "位置", render: (i) => (i as RepairItem).location ?? "", tone: () => "#475569" },
        { key: "repair_date", label: "日期", render: (i) => (i as RepairItem).repair_date ?? "", tone: () => "#475569" },
        { key: "executor", label: "执行人", render: (i) => (i as RepairItem).executor ?? "", tone: () => "#475569" },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#d97706" : "#64748b") },
      ];
    case "regulations":
      return [
        { key: "id", label: "编号", render: (i) => (i as RegulationItem).id, tone: () => "#0066ff" },
        { key: "title", label: "文档名称", render: (i) => (i as RegulationItem).title },
        { key: "doc_type", label: "类型", render: (i) => (i as RegulationItem).doc_type ?? "", tone: () => "#475569" },
        { key: "version", label: "版本", render: (i) => (i as RegulationItem).version ?? "", tone: () => "#475569" },
        { key: "publish_date", label: "发布日期", render: (i) => (i as RegulationItem).publish_date ?? "", tone: () => "#475569" },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#d97706" : "#64748b") },
      ];
    case "cases":
      return [
        { key: "id", label: "编号", render: (i) => (i as CaseItem).id, tone: () => "#0066ff" },
        { key: "title", label: "案例名称", render: (i) => (i as CaseItem).title },
        { key: "event_date", label: "日期", render: (i) => (i as CaseItem).event_date ?? "", tone: () => "#475569" },
        {
          key: "alarm_level",
          label: "等级",
          render: (i) => (i as CaseItem).alarm_level ?? "",
          tone: (i) => {
            const level = (i as CaseItem).alarm_level;
            if (!level) return "#64748b";
            if (level.includes("紧急")) return "#dc2626";
            if (level.includes("重要")) return "#ea580c";
            return "#eab308";
          },
        },
        { key: "foreign_body", label: "异物", render: (i) => (i as CaseItem).foreign_body ?? "", tone: () => "#475569" },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#d97706" : "#64748b") },
      ];
  }
}

interface Props {
  category: CategoryKey;
  items: KnowledgeItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function KnowledgeTable({ category, items, selectedId, onSelect }: Props) {
  if (items.length === 0) {
    return <div className="py-8 text-center text-[#64748b] text-xs font-mono">无匹配记录</div>;
  }

  const columns = getColumns(category);

  return (
    <table className="w-full font-mono text-xs">
      <thead>
        <tr className="text-left text-[13px] uppercase tracking-wider text-[#64748b] border-b border-[#e2e8f0] sticky top-0 bg-[#ffffff]">
          {columns.map((col) => (
            <th key={col.key} className="py-2 font-normal">
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[#e2e8f0]/60">
        {items.map((item) => {
          const isSelected = selectedId === item.id;
          return (
            <tr
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`cursor-pointer transition-colors ${
                isSelected ? "bg-[#0066ff]/10" : "hover:bg-[#f1f5f9]"
              }`}
            >
              {columns.map((col) => (
                <td key={col.key} className="py-2" style={{ color: col.tone?.(item) ?? "#0f172a" }}>
                  {col.render(item)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
