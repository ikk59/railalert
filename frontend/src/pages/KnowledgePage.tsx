

import { useEffect, useMemo, useState } from "react";
import { Cpu, Wrench, FileText, History } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import { getKnowledge } from "@/services/api";
import type { KnowledgeItem, KnowledgeCollection } from "@/types/railway";

const CATEGORIES = [
  { key: "devices", title: "设备档案", code: "DEV", icon: Cpu, count: 0 },
  { key: "repairs", title: "维修记录", code: "RPR", icon: Wrench, count: 0 },
  { key: "regulations", title: "规程文档", code: "REG", icon: FileText, count: 0 },
  { key: "cases", title: "历史案例", code: "CASE", icon: History, count: 0 },
] as const;

type CategoryKey = "devices" | "repairs" | "regulations" | "cases";

interface DeviceItem extends KnowledgeItem {
  location: string;
  model: string;
  manufacturer: string;
  install_date: string;
  last_maintenance: string | null;
}

interface RepairItem extends KnowledgeItem {
  location: string;
  repair_date: string;
  executor: string;
  type: string;
  duration: string;
}

interface RegulationItem extends KnowledgeItem {
  doc_type: string;
  version: string;
  publish_date: string;
  author: string;
}

interface CaseItem extends KnowledgeItem {
  location: string;
  event_date: string;
  alarm_level: string;
  foreign_body: string;
  size: string;
  confidence: number;
}

export default function KnowledgePage() {
  const [knowledge, setKnowledge] = useState<KnowledgeCollection>({
    devices: [],
    repairs: [],
    regulations: [],
    cases: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>("devices");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getKnowledge()
      .then((data) => {
        if (!cancelled) {
          setKnowledge(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    return CATEGORIES.map((c) => ({
      ...c,
      count: knowledge[c.key]?.length ?? 0,
    }));
  }, [knowledge]);

  const items = useMemo(() => {
    const data = knowledge[activeCategory] ?? [];
    if (!searchQuery.trim()) return data;
    const q = searchQuery.toLowerCase();
    return data.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [knowledge, activeCategory, searchQuery]);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return items.find((i) => i.id === selectedId) || null;
  }, [items, selectedId]);

  const activeCat = categories.find((c) => c.key === activeCategory)!;

  return (
    <div>
      <PageHeader
        code="05 · KNOWLEDGE"
        title="知识库管理"
        count={
          isLoading
            ? "LOADING..."
            : error
              ? `ERROR · ${error}`
              : `${categories.reduce((s, c) => s + c.count, 0)} RECORDS`
        }
      />

      {isLoading && (
        <div className="text-[11px] font-mono text-[#64748b] py-4">[ 加载知识库... ]</div>
      )}

      {error && !isLoading && (
        <div className="text-[11px] font-mono text-[#ef4444] py-4">[ 加载失败: {error} ]</div>
      )}

      <div className="grid gap-3" style={{ gridTemplateColumns: "200px 1fr" }}>
        <Panel title="分类" code="CATEG">
          <ul className="flex flex-col gap-1">
            {categories.map((c) => {
              const Icon = c.icon;
              const isActive = activeCategory === c.key;
              return (
                <li key={c.key}>
                  <button
                    onClick={() => {
                      setActiveCategory(c.key as CategoryKey);
                      setSelectedId(null);
                    }}
                    className={`w-full flex items-center justify-between px-2 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-[#06b6d4]/10 border-l-2 border-l-[#06b6d4] text-[#e5e7eb]"
                        : "hover:bg-white/[0.03] border-l-2 border-l-transparent text-[#9ca3af]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon size={14} className={isActive ? "text-[#06b6d4]" : "text-[#64748b]"} />
                      <span>{c.title}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[#64748b]">{c.count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <div className="grid gap-3" style={{ gridTemplateColumns: selected ? "1fr 340px" : "1fr" }}>
          <Panel
            title={activeCat.title}
            code={activeCat.code}
            right={
              <div className="flex items-center gap-2">
                <input
                  className="bg-[#1a2f50] border border-[#2e4470] px-2 py-1 font-mono text-[10px] text-[#e5e7eb] placeholder:text-[#64748b] focus:border-[#06b6d4] outline-none transition-colors w-36"
                  placeholder="搜索…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <button className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider border border-[#2e4470] text-[#9ca3af] hover:border-[#06b6d4] hover:text-[#06b6d4] transition-colors">
                  + 新增
                </button>
              </div>
            }
          >
            <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 260px)" }}>
              <KnowledgeTable
                category={activeCategory}
                items={items}
                selectedId={selectedId}
                onSelect={(id) => setSelectedId(selectedId === id ? null : id)}
              />
            </div>
          </Panel>

          {selected && (
            <Panel title="详情" code={selected.id} className="self-start">
              <KnowledgeDetail item={selected} category={activeCategory} />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function KnowledgeTable({
  category,
  items,
  selectedId,
  onSelect,
}: {
  category: CategoryKey;
  items: KnowledgeItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="py-8 text-center text-[#64748b] text-xs font-mono">
        无匹配记录
      </div>
    );
  }

  const columns = getColumns(category);

  return (
    <table className="w-full font-mono text-xs">
      <thead>
        <tr className="text-left text-[10px] uppercase tracking-wider text-[#64748b] border-b border-[#2e4470] sticky top-0 bg-[#1c2d4a]">
          {columns.map((col) => (
            <th key={col.key} className="py-2 font-normal">{col.label}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[#2e4470]/60">
        {items.map((item) => {
          const isSelected = selectedId === item.id;
          return (
            <tr
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`cursor-pointer transition-colors ${
                isSelected ? "bg-[#06b6d4]/10" : "hover:bg-white/[0.02]"
              }`}
            >
              {columns.map((col) => (
                <td key={col.key} className="py-2" style={{ color: col.tone?.(item) ?? "#e5e7eb" }}>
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

function getColumns(category: CategoryKey): ColumnDef[] {
  switch (category) {
    case "devices":
      return [
        { key: "id", label: "编号", render: (i) => (i as DeviceItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "名称", render: (i) => (i as DeviceItem).title },
        { key: "location", label: "位置", render: (i) => (i as DeviceItem).location, tone: () => "#9ca3af" },
        { key: "model", label: "型号", render: (i) => (i as DeviceItem).model, tone: () => "#9ca3af" },
        { key: "status", label: "状态", render: (i) => (i as DeviceItem).status, tone: (i) => (i as DeviceItem).status === "正常" ? "#10b981" : "#ef4444" },
      ];
    case "repairs":
      return [
        { key: "id", label: "编号", render: (i) => (i as RepairItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "维修内容", render: (i) => (i as RepairItem).title },
        { key: "location", label: "位置", render: (i) => (i as RepairItem).location, tone: () => "#9ca3af" },
        { key: "repair_date", label: "日期", render: (i) => (i as RepairItem).repair_date, tone: () => "#9ca3af" },
        { key: "executor", label: "执行人", render: (i) => (i as RepairItem).executor, tone: () => "#9ca3af" },
      ];
    case "regulations":
      return [
        { key: "id", label: "编号", render: (i) => (i as RegulationItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "文档名称", render: (i) => (i as RegulationItem).title },
        { key: "doc_type", label: "类型", render: (i) => (i as RegulationItem).doc_type, tone: () => "#9ca3af" },
        { key: "version", label: "版本", render: (i) => (i as RegulationItem).version, tone: () => "#9ca3af" },
        { key: "publish_date", label: "发布日期", render: (i) => (i as RegulationItem).publish_date, tone: () => "#9ca3af" },
      ];
    case "cases":
      return [
        { key: "id", label: "编号", render: (i) => (i as CaseItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "案例名称", render: (i) => (i as CaseItem).title },
        { key: "event_date", label: "日期", render: (i) => (i as CaseItem).event_date, tone: () => "#9ca3af" },
        { key: "alarm_level", label: "等级", render: (i) => (i as CaseItem).alarm_level, tone: (i) => {
          const level = (i as CaseItem).alarm_level;
          if (level.includes("紧急")) return "#ef4444";
          if (level.includes("重要")) return "#f97316";
          return "#fbbf24";
        }},
        { key: "foreign_body", label: "异物", render: (i) => (i as CaseItem).foreign_body, tone: () => "#9ca3af" },
      ];
  }
}

interface ColumnDef {
  key: string;
  label: string;
  render: (item: KnowledgeItem) => string;
  tone?: (item: KnowledgeItem) => string;
}

function KnowledgeDetail({ item, category }: { item: KnowledgeItem; category: CategoryKey }) {
  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex items-center gap-2">
        <span className="font-mono text-[10px] text-[#06b6d4]">{item.id}</span>
        <span className="font-mono text-sm font-semibold text-[#e5e7eb]">{item.title}</span>
      </div>

      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">基本信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="分类" value={item.category} />
          <Field label="状态" value={item.status} tone={item.status === "正常" || item.status === "现行" || item.status === "已处置" ? "#10b981" : "#f59e0b"} />
        </div>
      </div>

      {category === "devices" && <DeviceDetails item={item as DeviceItem} />}
      {category === "repairs" && <RepairDetails item={item as RepairItem} />}
      {category === "regulations" && <RegulationDetails item={item as RegulationItem} />}
      {category === "cases" && <CaseDetails item={item as CaseItem} />}

      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">标签</div>
        <div className="flex flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 font-mono text-[10px] border border-[#2e4470] text-[#9ca3af]"
              style={{ borderRadius: 2 }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">描述</div>
        <div className="bg-[#1a2f50] border border-[#2e4470] p-2 font-mono text-[11px] text-[#9ca3af] leading-relaxed" style={{ borderRadius: 4 }}>
          {item.description}
        </div>
      </div>
    </div>
  );
}

function DeviceDetails({ item }: { item: DeviceItem }) {
  return (
    <div>
      <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">设备信息</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Field label="位置" value={item.location} />
        <Field label="型号" value={item.model} />
        <Field label="制造商" value={item.manufacturer} />
        <Field label="安装日期" value={item.install_date} />
        <Field label="最近维护" value={item.last_maintenance ?? "无记录"} />
      </div>
    </div>
  );
}

function RepairDetails({ item }: { item: RepairItem }) {
  return (
    <div>
      <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">维修信息</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Field label="位置" value={item.location} />
        <Field label="维修日期" value={item.repair_date} />
        <Field label="执行人" value={item.executor} />
        <Field label="类型" value={item.type} />
        <Field label="耗时" value={item.duration} />
      </div>
    </div>
  );
}

function RegulationDetails({ item }: { item: RegulationItem }) {
  return (
    <div>
      <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">文档信息</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Field label="文档类型" value={item.doc_type} />
        <Field label="版本" value={item.version} />
        <Field label="发布日期" value={item.publish_date} />
        <Field label="作者" value={item.author} />
      </div>
    </div>
  );
}

function CaseDetails({ item }: { item: CaseItem }) {
  return (
    <div>
      <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">事件信息</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Field label="位置" value={item.location} />
        <Field label="事件日期" value={item.event_date} />
        <Field label="告警等级" value={item.alarm_level} tone={item.alarm_level.includes("紧急") ? "#ef4444" : item.alarm_level.includes("重要") ? "#f97316" : "#fbbf24"} />
        <Field label="异物类型" value={item.foreign_body} />
        <Field label="尺寸" value={item.size} />
        <Field label="置信度" value={`${(item.confidence * 100).toFixed(1)}%`} tone="#06b6d4" />
      </div>
    </div>
  );
}

function Field({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[#64748b] text-[10px] uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-mono text-[11px]" style={{ color: tone ?? "#e5e7eb" }}>{value}</div>
    </div>
  );
}
