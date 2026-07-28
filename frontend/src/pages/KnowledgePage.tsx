import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Trash2, Upload } from "lucide-react";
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
import type { KnowledgeStats, KnowledgeCitationsResponse } from "@/services/api";
import type { KnowledgeItem, KnowledgeCollection, KnowledgeNeighbor } from "@/types/railway";
import { CATEGORIES } from "@/features/knowledge/constants";
import type { CategoryKey } from "@/features/knowledge/constants";
import MicroGraph from "@/features/knowledge/MicroGraph";
import CitationTimeline from "@/features/knowledge/CitationTimeline";
import KnowledgeTable from "@/features/knowledge/KnowledgeTable";
import KnowledgeDetail from "@/features/knowledge/KnowledgeDetail";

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
  const lastRefreshAt = useRef<number>(0);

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

  const doAutoRefresh = useCallback(() => {
    const now = Date.now();
    if (now - lastRefreshAt.current < 2000) return;
    lastRefreshAt.current = now;
    refreshKnowledge().catch(() => {});
  }, [refreshKnowledge]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") doAutoRefresh();
    };
    const handleFocus = () => doAutoRefresh();
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [doAutoRefresh]);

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
        title="铁路知识大脑"
        count={
          isLoading
            ? "LOADING..."
            : error
              ? `ERROR · ${error}`
              : `${categories.reduce((s, c) => s + c.count, 0)} RECORDS`
        }
      />

      {isLoading && (
        <div className="text-[13px] font-mono text-[#64748b] py-4">[ 加载知识库... ]</div>
      )}
      {error && !isLoading && (
        <div className="text-[13px] font-mono text-[#dc2626] py-4">[ 加载失败: {error} ]</div>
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
                        ? "bg-[#0066ff]/10 border-l-2 border-l-[#0066ff] text-[#0f172a]"
                        : "hover:bg-[#f1f5f9] border-l-2 border-l-transparent text-[#475569]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon size={14} className={isActive ? "text-[#0066ff]" : "text-[#64748b]"} />
                      <span>{c.title}</span>
                    </span>
                    <span className="font-mono text-[13px] text-[#64748b]">{c.count}</span>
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
                className="bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1 font-mono text-[13px] text-[#0f172a] placeholder:text-[#64748b] focus:border-[#0066ff] outline-none transition-colors w-36"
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
                className="px-2 py-1 font-mono text-[13px] uppercase tracking-wider border border-[#e2e8f0] text-[#475569] hover:border-[#0066ff] hover:text-[#0066ff] transition-colors"
              >
                + 新增
              </button>
              <button
                onClick={() => { setUploadModal(true); setUploadError(null); }}
                className="px-2 py-1 font-mono text-[13px] uppercase tracking-wider border border-[#e2e8f0] text-[#475569] hover:border-[#059669] hover:text-[#059669] transition-colors flex items-center gap-1"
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
                  className="text-[13px] font-mono text-[#0066ff] hover:underline"
                >
                  ← 返回列表
                </button>
                <div className="flex-1" />
                <button
                  onClick={handlePrev}
                  disabled={currentIndex <= 0}
                  className="p-1 border border-[#e2e8f0] text-[#475569] hover:border-[#0066ff] hover:text-[#0066ff] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  style={{ borderRadius: 2 }}
                >
                  <ChevronLeft size={12} />
                </button>
                <span className="font-mono text-[13px] text-[#64748b] min-w-[48px] text-center">
                  {currentIndex >= 0 ? `${currentIndex + 1} / ${items.length}` : ""}
                </span>
                <button
                  onClick={handleNext}
                  disabled={currentIndex < 0 || currentIndex >= items.length - 1}
                  className="p-1 border border-[#e2e8f0] text-[#475569] hover:border-[#0066ff] hover:text-[#0066ff] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  style={{ borderRadius: 2 }}
                >
                  <ChevronRight size={12} />
                </button>
                <button
                  onClick={() => setFormModal({ mode: "edit", item: selected })}
                  className="p-1 border border-[#e2e8f0] text-[#475569] hover:border-[#d97706] hover:text-[#d97706] transition-colors"
                  style={{ borderRadius: 2 }}
                  title="编辑"
                >
                  <Pencil size={12} />
                </button>
                <button
                  onClick={() => setDeleteTarget(selected)}
                  className="p-1 border border-[#e2e8f0] text-[#475569] hover:border-[#dc2626] hover:text-[#dc2626] transition-colors"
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
              className="px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border border-[#e2e8f0] text-[#475569] hover:border-[#64748b] transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              取消
            </button>
            <button
              onClick={handleDeleteConfirm}
              disabled={submitting}
              className="px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border border-[#dc2626] text-[#dc2626] hover:bg-[#dc2626]/10 transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              {submitting ? "删除中…" : "确认删除"}
            </button>
          </>
        }
      >
        <div className="font-mono text-[13px] text-[#475569] leading-relaxed">
          确定要删除知识条目
          <span className="text-[#0066ff]"> {deleteTarget?.id} </span>
          <span className="text-[#0f172a]">「{deleteTarget?.title}」</span>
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
              className="px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border border-[#e2e8f0] text-[#475569] hover:border-[#64748b] transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              取消
            </button>
            <button
              onClick={handleUploadSubmit}
              disabled={!uploadFile || submitting}
              className="px-3 py-1.5 font-mono text-[13px] uppercase tracking-wider border border-[#059669] text-[#059669] hover:bg-[#059669]/10 transition-colors disabled:opacity-40"
              style={{ borderRadius: 2 }}
            >
              {submitting ? "上传中…" : "上传"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div
            className="border border-dashed border-[#e2e8f0] hover:border-[#059669] transition-colors p-6 text-center cursor-pointer"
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
              <div className="font-mono text-[13px] text-[#059669]">{uploadFile.name}（{(uploadFile.size / 1024).toFixed(1)} KB）</div>
            ) : (
              <div className="font-mono text-[13px] text-[#64748b]">
                拖拽文件到此处，或点击选择文件
                <br />
                <span className="text-[13px]">支持 TXT / Markdown / DOCX，最大 5 MB</span>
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
            <label className="block text-[#64748b] text-[13px] uppercase tracking-wider mb-1">标题（可选，默认取文件名）</label>
            <input
              type="text"
              className="w-full bg-[#f8fafc] border border-[#e2e8f0] px-2 py-1.5 font-mono text-[13px] text-[#0f172a] focus:border-[#0066ff] outline-none transition-colors"
              style={{ borderRadius: 2 }}
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder={uploadFile ? uploadFile.name.replace(/\.[^.]+$/, "") : ""}
            />
          </div>
          <div className="font-mono text-[13px] text-[#64748b] leading-relaxed">
            文档全文将被解析并存入「描述」字段，自动切块后进入向量索引，可被语义搜索和 Agent 引用。
          </div>
          {uploadError && <div className="font-mono text-[13px] text-[#dc2626]">{uploadError}</div>}
        </div>
      </Modal>
    </div>
  );
}
