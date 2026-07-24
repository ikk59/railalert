import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactECharts from "echarts-for-react";
import { Cpu, Wrench, FileText, History, ExternalLink, ChevronLeft, ChevronRight, Pencil, Trash2, Upload } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import KpiCard from "@/components/ui/KpiCard";
import Modal from "@/components/ui/Modal";
import KnowledgeForm from "@/components/KnowledgeForm";
import {
  getKnowledge,
  searchKnowledge,
  getKnowledgeStats,
  getKnowledgeNeighbors,
  getKnowledgeCitations,
  createKnowledge,
  updateKnowledge,
  deleteKnowledge,
  uploadKnowledgeDocument,
} from "@/services/api";
import type {
  KnowledgeStats,
  KnowledgeNeighbor,
  KnowledgeCitationsResponse,
  KnowledgeCitation,
} from "@/services/api";
import type { KnowledgeItem, KnowledgeCollection } from "@/types/railway";

const CATEGORIES = [
  { key: "devices", title: "设备档案", code: "DEV", icon: Cpu, count: 0 },
  { key: "repairs", title: "维修记录", code: "RPR", icon: Wrench, count: 0 },
  { key: "regulations", title: "规程文档", code: "REG", icon: FileText, count: 0 },
  { key: "cases", title: "历史案例", code: "CASE", icon: History, count: 0 },
] as const;

type CategoryKey = "devices" | "repairs" | "regulations" | "cases";

const CATEGORY_COLORS: Record<string, string> = {
  devices: "#06B6D4",
  repairs: "#10B981",
  regulations: "#F59E0B",
  cases: "#EF4444",
};

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  confirm: { label: "建议确认", color: "#10b981" },
  ignore: { label: "建议忽略", color: "#64748b" },
  escalate: { label: "建议升级", color: "#ef4444" },
  approve: { label: "已同意", color: "#10b981" },
  override: { label: "已驳回", color: "#f59e0b" },
  dismiss: { label: "已忽略", color: "#64748b" },
};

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
  const [searchResults, setSearchResults] = useState<KnowledgeItem[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [neighbors, setNeighbors] = useState<{
    nodes: KnowledgeNeighbor[];
    edges: { source: string; target: string; weight: number }[];
  } | null>(null);
  const [citations, setCitations] = useState<KnowledgeCitationsResponse | null>(null);
  const [formModal, setFormModal] = useState<{ mode: "create" | "edit"; item?: KnowledgeItem } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeItem | null>(null);
  const [uploadModal, setUploadModal] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(null);

  const urlId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("id");
  }, []);

  const refreshKnowledge = useCallback(async () => {
    const data = await getKnowledge();
    setKnowledge(data);
    setError(null);
    getKnowledgeStats().then(setStats).catch(() => {});
    return data;
  }, []);

  useEffect(() => {
    let cancelled = false;
    getKnowledge()
      .then((data) => {
        if (!cancelled) {
          setKnowledge(data);
          setError(null);
          if (urlId) {
            for (const [cat, items] of Object.entries(data)) {
              if (items.some((i: KnowledgeItem) => i.id === urlId)) {
                setActiveCategory(cat as CategoryKey);
                setSelectedId(urlId);
                break;
              }
            }
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    getKnowledgeStats()
      .then((s) => {
        if (!cancelled) setStats(s);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [urlId]);

  const handleFormSubmit = useCallback(
    async (item: Partial<KnowledgeItem>) => {
      if (!formModal) return;
      setSubmitting(true);
      try {
        if (formModal.mode === "create") {
          const created = await createKnowledge(activeCategory, item);
          await refreshKnowledge();
          setSelectedId(created.id);
        } else if (formModal.item) {
          await updateKnowledge(formModal.item.id, activeCategory, item);
          await refreshKnowledge();
        }
        setFormModal(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setSubmitting(false);
      }
    },
    [formModal, activeCategory, refreshKnowledge]
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await deleteKnowledge(deleteTarget.id);
      setDeleteTarget(null);
      setSelectedId(null);
      await refreshKnowledge();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }, [deleteTarget, refreshKnowledge]);

  const handleUploadSubmit = useCallback(async () => {
    if (!uploadFile) return;
    setSubmitting(true);
    setUploadError(null);
    try {
      const created = await uploadKnowledgeDocument(uploadFile, activeCategory, uploadTitle || undefined);
      await refreshKnowledge();
      setUploadModal(false);
      setUploadFile(null);
      setUploadTitle("");
      setSelectedId(created.id);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }, [uploadFile, uploadTitle, activeCategory, refreshKnowledge]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    getKnowledgeNeighbors(selectedId)
      .then((data) => {
        if (!cancelled) setNeighbors(data);
      })
      .catch(() => {});
    getKnowledgeCitations(selectedId)
      .then((data) => {
        if (!cancelled) setCitations(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const doSearch = useCallback(
    async (query: string, category: string) => {
      if (!query.trim()) {
        setSearchResults(null);
        setIsSearching(false);
        return;
      }
      try {
        const result = await searchKnowledge(query, category);
        setSearchResults(result.items as KnowledgeItem[]);
      } catch {
        const data = knowledge[category as CategoryKey] ?? [];
        const q = query.toLowerCase();
        setSearchResults(
          data.filter(
            (item) =>
              item.title.toLowerCase().includes(q) ||
              item.tags.some((t) => t.toLowerCase().includes(q))
          )
        );
      }
      setIsSearching(false);
    },
    [knowledge]
  );

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (!searchQuery.trim()) return;
    searchTimer.current = setTimeout(() => {
      setIsSearching(true);
      doSearch(searchQuery, activeCategory);
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [searchQuery, activeCategory, doSearch]);

  const categories = useMemo(() => {
    return CATEGORIES.map((c) => ({
      ...c,
      count: knowledge[c.key]?.length ?? 0,
    }));
  }, [knowledge]);

  const items = useMemo(() => {
    if (searchResults !== null) return searchResults;
    return knowledge[activeCategory] ?? [];
  }, [knowledge, activeCategory, searchResults]);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return (
      items.find((i) => i.id === selectedId) ||
      Object.values(knowledge).flat().find((i) => i.id === selectedId) ||
      null
    );
  }, [items, selectedId, knowledge]);

  const activeCat = categories.find((c) => c.key === activeCategory)!;

  const currentIndex = useMemo(() => {
    if (!selectedId) return -1;
    return items.findIndex((i) => i.id === selectedId);
  }, [selectedId, items]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) setSelectedId(items[currentIndex - 1].id);
  }, [currentIndex, items]);

  const handleNext = useCallback(() => {
    if (currentIndex >= 0 && currentIndex < items.length - 1) setSelectedId(items[currentIndex + 1].id);
  }, [currentIndex, items]);

  const handleNeighborClick = (neighborId: string) => {
    const neighborCategory = neighbors?.nodes.find((n) => n.id === neighborId)?.category;
    if (neighborCategory && CATEGORIES.some((c) => c.key === neighborCategory)) {
      setActiveCategory(neighborCategory as CategoryKey);
    }
    setSelectedId(neighborId);
  };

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

      {stats && (
        <div className="grid grid-cols-4 gap-3 mb-3">
          <KpiCard code="TOTAL" label="知识条目" value={stats.total} unit="条" tone="cyan" />
          <KpiCard code="REFS" label="总引用次数" value={stats.total_references} unit="次" tone="amber" />
          <KpiCard
            code="COVER"
            label="知识覆盖率"
            value={stats.total_categories > 0 ? `${Math.round((stats.covered_categories / stats.total_categories) * 100)}%` : "0%"}
            tone="emerald"
          />
          <KpiCard code="TODAY" label="Agent 今日引用" value={stats.today_agent_refs} unit="次" tone="cyan" />
        </div>
      )}

      <div className="grid gap-3" style={{ gridTemplateColumns: "200px 1fr 260px", height: "calc(100vh - 240px)" }}>
        <Panel title="分类" code="CATEG" className="overflow-hidden">
          <ul className="flex flex-col gap-1 overflow-y-auto">
            {categories.map((c) => {
              const Icon = c.icon;
              const isActive = activeCategory === c.key;
              return (
                <li key={c.key}>
                  <button
                    onClick={() => {
                      setActiveCategory(c.key as CategoryKey);
                      setSelectedId(null);
                      setSearchQuery("");
                      setSearchResults(null);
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

        <Panel
          title={activeCat.title}
          code={activeCat.code}
          right={
            <div className="flex items-center gap-2">
              <input
                className="bg-[#1a2f50] border border-[#2e4470] px-2 py-1 font-mono text-[10px] text-[#e5e7eb] placeholder:text-[#64748b] focus:border-[#06b6d4] outline-none transition-colors w-36"
                placeholder={isSearching ? "搜索中…" : "语义搜索…"}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setSearchResults(null);
                    setIsSearching(false);
                  }
                }}
              />
              <button
                onClick={() => setFormModal({ mode: "create" })}
                className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider border border-[#2e4470] text-[#9ca3af] hover:border-[#06b6d4] hover:text-[#06b6d4] transition-colors"
              >
                + 新增
              </button>
              <button
                onClick={() => { setUploadModal(true); setUploadError(null); }}
                className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider border border-[#2e4470] text-[#9ca3af] hover:border-[#10b981] hover:text-[#10b981] transition-colors flex items-center gap-1"
              >
                <Upload size={10} />
                上传文档
              </button>
            </div>
          }
          className="overflow-hidden"
        >
          {selected ? (
            <div className="overflow-y-auto flex flex-col min-h-0">
              <div className="flex items-center gap-2 mb-3">
                <button
                  onClick={() => setSelectedId(null)}
                  className="text-[10px] font-mono text-[#06b6d4] hover:underline"
                >
                  ← 返回列表
                </button>
                <div className="flex-1" />
                <button
                  onClick={handlePrev}
                  disabled={currentIndex <= 0}
                  className="p-1 border border-[#2e4470] text-[#9ca3af] hover:border-[#06b6d4] hover:text-[#06b6d4] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  style={{ borderRadius: 2 }}
                >
                  <ChevronLeft size={12} />
                </button>
                <span className="font-mono text-[10px] text-[#64748b] min-w-[48px] text-center">
                  {currentIndex >= 0 ? `${currentIndex + 1} / ${items.length}` : ""}
                </span>
                <button
                  onClick={handleNext}
                  disabled={currentIndex < 0 || currentIndex >= items.length - 1}
                  className="p-1 border border-[#2e4470] text-[#9ca3af] hover:border-[#06b6d4] hover:text-[#06b6d4] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  style={{ borderRadius: 2 }}
                >
                  <ChevronRight size={12} />
                </button>
                <button
                  onClick={() => setFormModal({ mode: "edit", item: selected })}
                  className="p-1 border border-[#2e4470] text-[#9ca3af] hover:border-[#f59e0b] hover:text-[#f59e0b] transition-colors"
                  style={{ borderRadius: 2 }}
                  title="编辑"
                >
                  <Pencil size={12} />
                </button>
                <button
                  onClick={() => setDeleteTarget(selected)}
                  className="p-1 border border-[#2e4470] text-[#9ca3af] hover:border-[#ef4444] hover:text-[#ef4444] transition-colors"
                  style={{ borderRadius: 2 }}
                  title="删除"
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <KnowledgeDetail item={selected} category={activeCategory} />
            </div>
          ) : (
            <div className="overflow-y-auto flex flex-col min-h-0">
              <KnowledgeTable
                category={activeCategory}
                items={items}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </div>
          )}
        </Panel>

        <div className="flex flex-col gap-3 min-h-0">
          {selected ? (
            <>
              <Panel title="关联图谱" code="GRAPH" className="overflow-hidden flex-1 min-h-0">
                <MicroGraph
                  centerId={selectedId!}
                  nodes={neighbors?.nodes ?? []}
                  edges={neighbors?.edges ?? []}
                  onNodeClick={handleNeighborClick}
                />
              </Panel>
              <Panel title="Agent 引用" code="AGENT" className="overflow-hidden flex-1 min-h-0">
                <CitationTimeline citations={citations} />
              </Panel>
            </>
          ) : (
            <Panel title="Agent 关联" code="AGENT" className="overflow-hidden">
              <div className="py-12 text-center text-[#64748b] text-xs font-mono">
                选择一条知识查看关联
              </div>
            </Panel>
          )}
        </div>
      </div>

      <Modal
        title={formModal?.mode === "create" ? `新增 · ${activeCat.title}` : `编辑 · ${formModal?.item?.id ?? ""}`}
        open={formModal !== null}
        onClose={() => setFormModal(null)}
      >
        {formModal && (
          <KnowledgeForm
            key={`${formModal.mode}-${formModal.item?.id ?? "new"}-${activeCategory}`}
            category={activeCategory}
            initial={formModal.item ?? null}
            onSubmit={handleFormSubmit}
            onCancel={() => setFormModal(null)}
            submitting={submitting}
          />
        )}
      </Modal>

      <Modal
        title="确认删除"
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        width={420}
        footer={
          <>
            <button
              onClick={() => setDeleteTarget(null)}
              disabled={submitting}
              className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider border border-[#2e4470] text-[#9ca3af] hover:border-[#64748b] transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              取消
            </button>
            <button
              onClick={handleDeleteConfirm}
              disabled={submitting}
              className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider border border-[#ef4444] text-[#ef4444] hover:bg-[#ef4444]/10 transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              {submitting ? "删除中…" : "确认删除"}
            </button>
          </>
        }
      >
        <div className="font-mono text-[11px] text-[#9ca3af] leading-relaxed">
          确定要删除知识条目
          <span className="text-[#06b6d4]"> {deleteTarget?.id} </span>
          <span className="text-[#e5e7eb]">「{deleteTarget?.title}」</span>
          吗？此操作将同时清除其向量索引和引用记录，不可恢复。
        </div>
      </Modal>

      <Modal
        title={`上传文档 · ${activeCat.title}`}
        open={uploadModal}
        onClose={() => { setUploadModal(false); setUploadFile(null); setUploadTitle(""); setUploadError(null); }}
        width={460}
        footer={
          <>
            <button
              onClick={() => { setUploadModal(false); setUploadFile(null); setUploadTitle(""); setUploadError(null); }}
              disabled={submitting}
              className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider border border-[#2e4470] text-[#9ca3af] hover:border-[#64748b] transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              取消
            </button>
            <button
              onClick={handleUploadSubmit}
              disabled={!uploadFile || submitting}
              className="px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider border border-[#10b981] text-[#10b981] hover:bg-[#10b981]/10 transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              {submitting ? "上传中…" : "上传"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div
            className="border border-dashed border-[#2e4470] hover:border-[#10b981] transition-colors p-6 text-center cursor-pointer"
            style={{ borderRadius: 4 }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) setUploadFile(f);
            }}
            onClick={() => document.getElementById("knowledge-upload-input")?.click()}
          >
            <Upload size={20} className="mx-auto mb-2 text-[#64748b]" />
            {uploadFile ? (
              <div className="font-mono text-[11px] text-[#10b981]">{uploadFile.name}（{(uploadFile.size / 1024).toFixed(1)} KB）</div>
            ) : (
              <div className="font-mono text-[11px] text-[#64748b]">
                拖拽文件到此处，或点击选择文件
                <br />
                <span className="text-[10px]">支持 TXT / Markdown / DOCX，最大 5 MB</span>
              </div>
            )}
            <input
              id="knowledge-upload-input"
              type="file"
              accept=".txt,.md,.markdown,.docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setUploadFile(f);
                e.target.value = "";
              }}
            />
          </div>
          <div>
            <label className="block text-[#64748b] text-[10px] uppercase tracking-wider mb-1">标题（可选，默认取文件名）</label>
            <input
              type="text"
              className="w-full bg-[#1a2f50] border border-[#2e4470] px-2 py-1.5 font-mono text-[11px] text-[#e5e7eb] focus:border-[#06b6d4] outline-none transition-colors"
              style={{ borderRadius: 2 }}
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder={uploadFile ? uploadFile.name.replace(/\.[^.]+$/, "") : ""}
            />
          </div>
          <div className="font-mono text-[10px] text-[#64748b] leading-relaxed">
            文档全文将被解析并存入「描述」字段，自动切块后进入向量索引，可被语义搜索和 Agent 引用。
          </div>
          {uploadError && <div className="font-mono text-[10px] text-[#ef4444]">{uploadError}</div>}
        </div>
      </Modal>
    </div>
  );
}

function MicroGraph({
  centerId,
  nodes,
  edges,
  onNodeClick,
}: {
  centerId: string;
  nodes: KnowledgeNeighbor[];
  edges: { source: string; target: string; weight: number }[];
  onNodeClick: (id: string) => void;
}) {
  const uniqueNodes = useMemo(() => {
    const seen = new Map<string, KnowledgeNeighbor>();
    for (const n of nodes) {
      if (n.id !== centerId && !seen.has(n.id)) {
        seen.set(n.id, n);
      }
    }
    return Array.from(seen.values());
  }, [nodes, centerId]);

  if (uniqueNodes.length === 0) {
    return <div className="py-8 text-center text-[#64748b] text-xs font-mono">暂无关联节点</div>;
  }

  const nodeIds = new Set([centerId, ...uniqueNodes.map((n) => n.id)]);

  const option = {
    tooltip: {
      confine: true,
      backgroundColor: "#1A2F50",
      borderColor: "#2E4470",
      textStyle: { color: "#E5E7EB", fontSize: 11 },
      formatter: (params: { dataType: string; data: Record<string, unknown> }) => {
        if (params.dataType === "node") {
          const d = params.data as { title: string; category: string; refs: number; weight: number };
          return `${d.title}<br/>分类: ${d.category}<br/>引用: ${d.refs} 次<br/>关联强度: ${d.weight}`;
        }
        return `关联强度: ${(params.data as { weight: number }).weight}`;
      },
    },
    series: [
      {
        type: "graph",
        layout: "force",
        roam: false,
        animation: false,
        force: { repulsion: 150, edgeLength: [60, 120], gravity: 0.15 },
        data: [
          {
            id: centerId,
            name: "当前",
            symbolSize: 20,
            itemStyle: { color: "#06B6D4" },
            label: { show: true, fontSize: 10, color: "#06B6D4", fontWeight: "bold" },
            title: "当前条目",
            category: "center",
            refs: 0,
            weight: 0,
          },
          ...uniqueNodes.map((n) => ({
            id: n.id,
            name: n.title.slice(0, 12),
            symbolSize: Math.max(10, 10 + n.refs * 3),
            category: n.category,
            itemStyle: { color: CATEGORY_COLORS[n.category] ?? "#64748B" },
            label: { show: true, fontSize: 8, color: "#9CA3AF" },
            title: n.title,
            refs: n.refs,
            weight: n.weight,
          })),
        ],
        edges: edges
          .filter((e) => nodeIds.has(e.target))
          .map((e) => ({
            source: centerId,
            target: e.target,
            lineStyle: { width: Math.max(1, e.weight * 2), color: "#2E4470" },
          })),
        emphasis: {
          focus: "adjacency",
          lineStyle: { width: 2 },
        },
      },
    ],
  };

  return (
    <ReactECharts
      option={option}
      style={{ height: "100%", width: "100%" }}
      onEvents={{
        click: (params: { dataType?: string; data?: Record<string, unknown> }) => {
          if (params.dataType === "node" && params.data && typeof (params.data as { id: string }).id === "string") {
            const clickedId = (params.data as { id: string }).id;
            if (clickedId !== centerId) {
              onNodeClick(clickedId);
            }
          }
        },
      }}
    />
  );
}

function CitationTimeline({ citations }: { citations: KnowledgeCitationsResponse | null }) {
  if (!citations || citations.total === 0) {
    return <div className="py-8 text-center text-[#64748b] text-xs font-mono">暂无引用记录</div>;
  }

  return (
    <div className="overflow-y-auto flex flex-col min-h-0">
      <div className="font-mono text-[10px] text-[#64748b] mb-2">共 {citations.total} 次引用</div>
      <div className="space-y-2 border-l-2 border-[#2e4470] pl-3">
        {citations.citations.map((c: KnowledgeCitation, i: number) => {
          const actionInfo = c.action ? ACTION_LABELS[c.action] : null;
          return (
            <div key={i}>
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono px-1 py-0.5 border border-[#2e4470] text-[#9ca3af]">
                  {c.source_type === "agent_decision" ? "Agent" : "对话"}
                </span>
                {actionInfo && (
                  <span className="text-[9px] font-mono" style={{ color: actionInfo.color }}>
                    {actionInfo.label}
                  </span>
                )}
                <span className="text-[9px] font-mono text-[#64748b] ml-auto">
                  {c.created_at?.slice(5, 16).replace("T", " ")}
                </span>
              </div>
              {c.alarm_id && (
                <a
                  href={`/alerts?alarm_id=${encodeURIComponent(c.alarm_id)}`}
                  className="text-[9px] font-mono text-[#06b6d4] hover:underline flex items-center gap-1 mt-0.5"
                >
                  <ExternalLink size={8} />
                  {c.alarm_id}
                </a>
              )}
            </div>
          );
        })}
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
    return <div className="py-8 text-center text-[#64748b] text-xs font-mono">无匹配记录</div>;
  }

  const columns = getColumns(category);

  return (
    <table className="w-full font-mono text-xs">
      <thead>
        <tr className="text-left text-[10px] uppercase tracking-wider text-[#64748b] border-b border-[#2e4470] sticky top-0 bg-[#1c2d4a]">
          {columns.map((col) => (
            <th key={col.key} className="py-2 font-normal">
              {col.label}
            </th>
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
        { key: "id", label: "编号", render: (i) => (i as DeviceItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "名称", render: (i) => (i as DeviceItem).title },
        { key: "location", label: "位置", render: (i) => (i as DeviceItem).location, tone: () => "#9ca3af" },
        { key: "model", label: "型号", render: (i) => (i as DeviceItem).model, tone: () => "#9ca3af" },
        { key: "status", label: "状态", render: (i) => (i as DeviceItem).status, tone: (i) => ((i as DeviceItem).status === "正常" ? "#10b981" : "#ef4444") },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#f59e0b" : "#64748b") },
      ];
    case "repairs":
      return [
        { key: "id", label: "编号", render: (i) => (i as RepairItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "维修内容", render: (i) => (i as RepairItem).title },
        { key: "location", label: "位置", render: (i) => (i as RepairItem).location, tone: () => "#9ca3af" },
        { key: "repair_date", label: "日期", render: (i) => (i as RepairItem).repair_date, tone: () => "#9ca3af" },
        { key: "executor", label: "执行人", render: (i) => (i as RepairItem).executor, tone: () => "#9ca3af" },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#f59e0b" : "#64748b") },
      ];
    case "regulations":
      return [
        { key: "id", label: "编号", render: (i) => (i as RegulationItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "文档名称", render: (i) => (i as RegulationItem).title },
        { key: "doc_type", label: "类型", render: (i) => (i as RegulationItem).doc_type, tone: () => "#9ca3af" },
        { key: "version", label: "版本", render: (i) => (i as RegulationItem).version, tone: () => "#9ca3af" },
        { key: "publish_date", label: "发布日期", render: (i) => (i as RegulationItem).publish_date, tone: () => "#9ca3af" },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#f59e0b" : "#64748b") },
      ];
    case "cases":
      return [
        { key: "id", label: "编号", render: (i) => (i as CaseItem).id, tone: () => "#06b6d4" },
        { key: "title", label: "案例名称", render: (i) => (i as CaseItem).title },
        { key: "event_date", label: "日期", render: (i) => (i as CaseItem).event_date, tone: () => "#9ca3af" },
        {
          key: "alarm_level",
          label: "等级",
          render: (i) => (i as CaseItem).alarm_level,
          tone: (i) => {
            const level = (i as CaseItem).alarm_level;
            if (level.includes("紧急")) return "#ef4444";
            if (level.includes("重要")) return "#f97316";
            return "#fbbf24";
          },
        },
        { key: "foreign_body", label: "异物", render: (i) => (i as CaseItem).foreign_body, tone: () => "#9ca3af" },
        { key: "ref", label: "引用", render: (i) => String(i.reference_count ?? 0), tone: (i) => ((i.reference_count ?? 0) > 0 ? "#f59e0b" : "#64748b") },
      ];
  }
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
          <Field label="被引用次数" value={String(item.reference_count ?? 0)} tone={(item.reference_count ?? 0) > 0 ? "#f59e0b" : "#64748b"} />
          {typeof item.source_file === "string" && item.source_file && (
            <Field label="来源文件" value={item.source_file} tone="#10b981" />
          )}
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
            <span key={tag} className="px-1.5 py-0.5 font-mono text-[10px] border border-[#2e4470] text-[#9ca3af]" style={{ borderRadius: 2 }}>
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
      <div className="font-mono text-[11px]" style={{ color: tone ?? "#e5e7eb" }}>
        {value}
      </div>
    </div>
  );
}
