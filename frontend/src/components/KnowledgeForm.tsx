import { useState } from "react";
import type { KnowledgeItem } from "@/types/railway";

export type CategoryKey = "devices" | "repairs" | "regulations" | "cases";

interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "number" | "date";
  required?: boolean;
}

const COMMON_FIELDS: FieldDef[] = [
  { key: "title", label: "名称", required: true },
  { key: "tags", label: "标签（逗号分隔）" },
  { key: "status", label: "状态" },
];

const CATEGORY_FIELDS: Record<CategoryKey, FieldDef[]> = {
  devices: [
    { key: "location", label: "位置" },
    { key: "model", label: "型号" },
    { key: "manufacturer", label: "制造商" },
    { key: "install_date", label: "安装日期", type: "date" },
    { key: "last_maintenance", label: "最近维护", type: "date" },
  ],
  repairs: [
    { key: "location", label: "位置" },
    { key: "repair_date", label: "维修日期", type: "date" },
    { key: "executor", label: "执行人" },
    { key: "type", label: "类型" },
    { key: "duration", label: "耗时" },
  ],
  regulations: [
    { key: "doc_type", label: "文档类型" },
    { key: "version", label: "版本" },
    { key: "publish_date", label: "发布日期", type: "date" },
    { key: "author", label: "作者/部门" },
  ],
  cases: [
    { key: "location", label: "位置" },
    { key: "event_date", label: "事件日期", type: "date" },
    { key: "alarm_level", label: "告警等级" },
    { key: "foreign_body", label: "异物类型" },
    { key: "size", label: "尺寸" },
    { key: "confidence", label: "置信度(0-1)", type: "number" },
  ],
};

interface Props {
  category: CategoryKey;
  initial?: KnowledgeItem | null;
  onSubmit: (item: Partial<KnowledgeItem>) => void;
  onCancel: () => void;
  submitting?: boolean;
}

function buildInitialValues(category: CategoryKey, initial?: KnowledgeItem | null): Record<string, string> {
  const init: Record<string, string> = {};
  const fields = [...COMMON_FIELDS, ...CATEGORY_FIELDS[category]];
  const initRecord = initial as Record<string, unknown> | undefined | null;
  for (const f of fields) {
    const raw = initRecord?.[f.key];
    if (f.key === "tags") {
      init[f.key] = Array.isArray(raw) ? raw.join(", ") : (raw as string) ?? "";
    } else {
      init[f.key] = raw != null ? String(raw) : "";
    }
  }
  init["description"] = initial?.description ?? "";
  return init;
}

export default function KnowledgeForm({ category, initial, onSubmit, onCancel, submitting }: Props) {
  const [values, setValues] = useState<Record<string, string>>(() => buildInitialValues(category, initial));
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    if (!values["title"]?.trim()) {
      setError("名称必填");
      return;
    }
    const item: Partial<KnowledgeItem> = {
      title: values["title"].trim(),
      description: values["description"] ?? "",
      status: values["status"]?.trim() || "正常",
      tags: values["tags"]
        ? values["tags"].split(",").map((t) => t.trim()).filter(Boolean)
        : [],
    };
    for (const f of CATEGORY_FIELDS[category]) {
      const v = values[f.key]?.trim() ?? "";
      if (f.type === "number") {
        const n = parseFloat(v);
        (item as Record<string, unknown>)[f.key] = v === "" || isNaN(n) ? null : n;
      } else {
        (item as Record<string, unknown>)[f.key] = v || null;
      }
    }
    onSubmit(item);
  };

  const fields = [...COMMON_FIELDS, ...CATEGORY_FIELDS[category]];

  return (
    <div className="flex flex-col gap-3">
      {fields.map((f) => (
        <div key={f.key}>
          <label className="block text-[#64748b] text-[10px] uppercase tracking-wider mb-1">
            {f.label}
            {f.required && <span className="text-[#ef4444]"> *</span>}
          </label>
          <input
            type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
            step={f.type === "number" ? "0.01" : undefined}
            className="w-full bg-[#1a2f50] border border-[#2e4470] px-2 py-1.5 font-mono text-[11px] text-[#e5e7eb] focus:border-[#06b6d4] outline-none transition-colors"
            style={{ borderRadius: 2 }}
            value={values[f.key] ?? ""}
            onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
          />
        </div>
      ))}
      <div>
        <label className="block text-[#64748b] text-[10px] uppercase tracking-wider mb-1">描述</label>
        <textarea
          rows={4}
          className="w-full bg-[#1a2f50] border border-[#2e4470] px-2 py-1.5 font-mono text-[11px] text-[#e5e7eb] focus:border-[#06b6d4] outline-none transition-colors resize-y"
          style={{ borderRadius: 2 }}
          value={values["description"] ?? ""}
          onChange={(e) => setValues((prev) => ({ ...prev, description: e.target.value }))}
        />
      </div>
      {error && <div className="font-mono text-[10px] text-[#ef4444]">{error}</div>}
      <div className="flex justify-end gap-2 pt-1">
        <button
          onClick={onCancel}
          disabled={submitting}
          className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider border border-[#2e4470] text-[#9ca3af] hover:border-[#64748b] transition-colors disabled:opacity-40"
          style={{ borderRadius: 2 }}
        >
          取消
        </button>
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider border border-[#06b6d4] text-[#06b6d4] hover:bg-[#06b6d4]/10 transition-colors disabled:opacity-40"
          style={{ borderRadius: 2 }}
        >
          {submitting ? "提交中…" : "保存"}
        </button>
      </div>
    </div>
  );
}
