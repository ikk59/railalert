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
    { key: "scope", label: "适用范围" },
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

interface SpecEntry { key: string; value: string }
interface TimelineEntry { stage: string; description: string; time: string }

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

function buildInitialSpecs(initial?: KnowledgeItem | null): SpecEntry[] {
  const item = initial as { specs?: SpecEntry[] } | null | undefined;
  return item?.specs?.map((s) => ({ ...s })) ?? [];
}

function buildInitialTimeline(initial?: KnowledgeItem | null): TimelineEntry[] {
  const item = initial as { timeline?: TimelineEntry[] } | null | undefined;
  return item?.timeline?.map((t) => ({ ...t })) ?? [];
}

function buildInitialCauseProcessResult(initial?: KnowledgeItem | null): { cause: string; process: string; result: string } {
  const item = initial as { cause?: string; process?: string; result?: string } | null | undefined;
  return {
    cause: item?.cause ?? "",
    process: item?.process ?? "",
    result: item?.result ?? "",
  };
}

export default function KnowledgeForm({ category, initial, onSubmit, onCancel, submitting }: Props) {
  const [values, setValues] = useState<Record<string, string>>(() => buildInitialValues(category, initial));
  const [error, setError] = useState<string | null>(null);
  const [specs, setSpecs] = useState<SpecEntry[]>(() => category === "devices" ? buildInitialSpecs(initial) : []);
  const [timeline, setTimeline] = useState<TimelineEntry[]>(() => category === "repairs" ? buildInitialTimeline(initial) : []);
  const [cpr, setCpr] = useState(() => category === "cases" ? buildInitialCauseProcessResult(initial) : { cause: "", process: "", result: "" });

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

    if (category === "devices" && specs.length > 0) {
      (item as Record<string, unknown>).specs = specs.filter((s) => s.key.trim());
    }
    if (category === "repairs" && timeline.length > 0) {
      (item as Record<string, unknown>).timeline = timeline.filter((t) => t.stage.trim());
    }
    if (category === "cases") {
      if (cpr.cause.trim()) (item as Record<string, unknown>).cause = cpr.cause.trim();
      if (cpr.process.trim()) (item as Record<string, unknown>).process = cpr.process.trim();
      if (cpr.result.trim()) (item as Record<string, unknown>).result = cpr.result.trim();
    }

    onSubmit(item);
  };

  const fields = [...COMMON_FIELDS, ...CATEGORY_FIELDS[category]];

  return (
    <div className="flex flex-col gap-3">
      {fields.map((f) => (
        <div key={f.key}>
          <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">
            {f.label}
            {f.required && <span className="text-[#dc2626]"> *</span>}
          </label>
          <input
            type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
            step={f.type === "number" ? "0.01" : undefined}
            className="w-full bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1.5 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none transition-colors"
            style={{ borderRadius: 2 }}
            value={values[f.key] ?? ""}
            onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
          />
        </div>
      ))}

      {category === "devices" && (
        <div>
          <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">
            技术参数（可选）
          </label>
          <div className="flex flex-col gap-1">
            {specs.map((s, i) => (
              <div key={i} className="flex gap-1 items-center">
                <input
                  className="flex-1 bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none"
                  style={{ borderRadius: 2 }}
                  placeholder="参数名"
                  value={s.key}
                  onChange={(e) => setSpecs((prev) => prev.map((p, j) => j === i ? { ...p, key: e.target.value } : p))}
                />
                <input
                  className="flex-1 bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none"
                  style={{ borderRadius: 2 }}
                  placeholder="值"
                  value={s.value}
                  onChange={(e) => setSpecs((prev) => prev.map((p, j) => j === i ? { ...p, value: e.target.value } : p))}
                />
                <button
                  onClick={() => setSpecs((prev) => prev.filter((_, j) => j !== i))}
                  className="text-[#64748b] hover:text-[#dc2626] text-[13px] px-1"
                >
                  x
                </button>
              </div>
            ))}
            <button
              onClick={() => setSpecs((prev) => [...prev, { key: "", value: "" }])}
              className="font-mono text-[13px] text-[#0066ff] hover:underline text-left"
            >
              + 添加参数
            </button>
          </div>
        </div>
      )}

      {category === "repairs" && (
        <div>
          <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">
            处置时间线（可选）
          </label>
          <div className="flex flex-col gap-1">
            {timeline.map((t, i) => (
              <div key={i} className="flex gap-1 items-center">
                <input
                  className="w-20 bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none"
                  style={{ borderRadius: 2 }}
                  placeholder="阶段"
                  value={t.stage}
                  onChange={(e) => setTimeline((prev) => prev.map((p, j) => j === i ? { ...p, stage: e.target.value } : p))}
                />
                <input
                  className="w-16 bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none"
                  style={{ borderRadius: 2 }}
                  placeholder="时间"
                  value={t.time}
                  onChange={(e) => setTimeline((prev) => prev.map((p, j) => j === i ? { ...p, time: e.target.value } : p))}
                />
                <input
                  className="flex-1 bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none"
                  style={{ borderRadius: 2 }}
                  placeholder="描述"
                  value={t.description}
                  onChange={(e) => setTimeline((prev) => prev.map((p, j) => j === i ? { ...p, description: e.target.value } : p))}
                />
                <button
                  onClick={() => setTimeline((prev) => prev.filter((_, j) => j !== i))}
                  className="text-[#64748b] hover:text-[#dc2626] text-[13px] px-1"
                >
                  x
                </button>
              </div>
            ))}
            <button
              onClick={() => setTimeline((prev) => [...prev, { stage: "", description: "", time: "" }])}
              className="font-mono text-[13px] text-[#0066ff] hover:underline text-left"
            >
              + 添加阶段
            </button>
          </div>
        </div>
      )}

      {category === "cases" && (
        <div className="flex flex-col gap-2">
          <div>
            <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">起因（可选）</label>
            <textarea
              rows={2}
              className="w-full bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1.5 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none transition-colors resize-y"
              style={{ borderRadius: 2 }}
              value={cpr.cause}
              onChange={(e) => setCpr((prev) => ({ ...prev, cause: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">经过（可选）</label>
            <textarea
              rows={2}
              className="w-full bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1.5 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none transition-colors resize-y"
              style={{ borderRadius: 2 }}
              value={cpr.process}
              onChange={(e) => setCpr((prev) => ({ ...prev, process: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">结果（可选）</label>
            <textarea
              rows={2}
              className="w-full bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1.5 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none transition-colors resize-y"
              style={{ borderRadius: 2 }}
              value={cpr.result}
              onChange={(e) => setCpr((prev) => ({ ...prev, result: e.target.value }))}
            />
          </div>
        </div>
      )}

      <div>
        <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">描述</label>
        <textarea
          rows={4}
          className="w-full bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1.5 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none transition-colors resize-y"
          style={{ borderRadius: 2 }}
          value={values["description"] ?? ""}
          onChange={(e) => setValues((prev) => ({ ...prev, description: e.target.value }))}
        />
      </div>
      {error && <div className="font-mono text-[13px] text-[#dc2626]">{error}</div>}
      <div className="flex justify-end gap-2 pt-1">
        <button
          onClick={onCancel}
          disabled={submitting}
          className="px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border border-[#e2e8f0] text-[#475569] hover:border-[#64748b] transition-colors disabled:opacity-40"
          style={{ borderRadius: 2 }}
        >
          取消
        </button>
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border border-[#0066ff] text-[#0066ff] hover:bg-[#0066ff]/10 transition-colors disabled:opacity-40"
          style={{ borderRadius: 2 }}
        >
          {submitting ? "提交中…" : "保存"}
        </button>
      </div>
    </div>
  );
}
