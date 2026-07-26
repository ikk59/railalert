import Field from "@/components/ui/Field";
import type { KnowledgeItem, DeviceItem, RepairItem, RegulationItem, CaseItem } from "@/types/railway";
import type { CategoryKey } from "./constants";

function DeviceDetails({ item }: { item: DeviceItem }) {
  return (
    <div className="flex flex-col gap-3">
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

      {item.specs && item.specs.length > 0 && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">技术参数</div>
          <table className="w-full text-[11px] font-mono">
            <tbody>
              {item.specs.map((s, i) => (
                <tr key={i} className="border-b border-[#2e4470]/50">
                  <td className="py-1 pr-3 text-[#64748b] whitespace-nowrap">{s.key}</td>
                  <td className="py-1 text-[#e5e7eb]">{s.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {item.maintenance_log && item.maintenance_log.length > 0 && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">维护记录</div>
          <div className="flex flex-col gap-0">
            {item.maintenance_log.map((log, i) => (
              <div key={i} className="flex gap-3 pb-3 relative">
                <div className="flex flex-col items-center">
                  <span className="w-2 h-2 rounded-full bg-[#06b6d4] shrink-0 mt-1" />
                  {i < item.maintenance_log!.length - 1 && (
                    <span className="w-px flex-1 bg-[#2e4470] mt-1" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-[#06b6d4]">{log.date}</span>
                    <span className="font-mono text-[10px] text-[#9ca3af]">{log.action}</span>
                  </div>
                  <div className="font-mono text-[10px] text-[#64748b] mt-0.5">{log.result}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RepairDetails({ item }: { item: RepairItem }) {
  return (
    <div className="flex flex-col gap-3">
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

      {item.timeline && item.timeline.length > 0 && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">处置时间线</div>
          <div className="flex flex-col gap-0">
            {item.timeline.map((step, i) => (
              <div key={i} className="flex gap-3 pb-3 relative">
                <div className="flex flex-col items-center">
                  <span
                    className="w-2 h-2 rounded-full shrink-0 mt-1"
                    style={{ background: i === item.timeline!.length - 1 && item.status !== "已完成" ? "#f59e0b" : "#10b981" }}
                  />
                  {i < item.timeline!.length - 1 && (
                    <span className="w-px flex-1 bg-[#2e4470] mt-1" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold" style={{ color: "#10b981" }}>{step.stage}</span>
                    {step.time && (
                      <span className="font-mono text-[10px] text-[#64748b]">{step.time}</span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-[#9ca3af] mt-0.5">{step.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RegulationDetails({ item }: { item: RegulationItem }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">文档信息</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Field label="文档类型" value={item.doc_type} />
          <Field label="版本" value={item.version} />
          <Field label="发布日期" value={item.publish_date} />
          <Field label="作者" value={item.author} />
        </div>
      </div>

      {item.scope && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">适用范围</div>
          <div className="bg-[#1a2f50] border border-[#2e4470] px-2.5 py-1.5 font-mono text-[11px] text-[#9ca3af]" style={{ borderRadius: 3 }}>
            {item.scope}
          </div>
        </div>
      )}

      {item.articles && item.articles.length > 0 && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">条款列表</div>
          <div className="flex flex-col gap-2">
            {item.articles.map((art, i) => (
              <div key={i} className="border border-[#2e4470] px-2.5 py-2" style={{ borderRadius: 3 }}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-[10px] text-[#f59e0b]">{art.number}</span>
                  <span className="font-mono text-[11px] text-[#e5e7eb]">{art.title}</span>
                </div>
                <div className="font-mono text-[10px] text-[#9ca3af] leading-relaxed">{art.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CaseDetails({ item }: { item: CaseItem }) {
  return (
    <div className="flex flex-col gap-3">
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

      {(item.cause || item.process || item.result) && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">事件还原</div>
          <div className="grid grid-cols-3 gap-2">
            {item.cause && (
              <div className="border border-[#2e4470] px-2.5 py-2" style={{ borderRadius: 3, borderTopColor: "#ef4444", borderTopWidth: 2 }}>
                <div className="font-mono text-[10px] text-[#ef4444] mb-1">起因</div>
                <div className="font-mono text-[10px] text-[#9ca3af] leading-relaxed">{item.cause}</div>
              </div>
            )}
            {item.process && (
              <div className="border border-[#2e4470] px-2.5 py-2" style={{ borderRadius: 3, borderTopColor: "#f59e0b", borderTopWidth: 2 }}>
                <div className="font-mono text-[10px] text-[#f59e0b] mb-1">经过</div>
                <div className="font-mono text-[10px] text-[#9ca3af] leading-relaxed">{item.process}</div>
              </div>
            )}
            {item.result && (
              <div className="border border-[#2e4470] px-2.5 py-2" style={{ borderRadius: 3, borderTopColor: "#10b981", borderTopWidth: 2 }}>
                <div className="font-mono text-[10px] text-[#10b981] mb-1">结果</div>
                <div className="font-mono text-[10px] text-[#9ca3af] leading-relaxed">{item.result}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {item.detection_metrics && item.detection_metrics.length > 0 && (
        <div>
          <div className="text-[#06b6d4] font-mono text-[10px] uppercase tracking-wider mb-2">检测指标</div>
          <div className="grid grid-cols-4 gap-2">
            {item.detection_metrics.map((m, i) => (
              <div key={i} className="border border-[#2e4470] px-2 py-1.5 text-center" style={{ borderRadius: 3 }}>
                <div className="font-mono text-[9px] text-[#64748b] uppercase">{m.metric}</div>
                <div className="font-mono text-[11px] text-[#06b6d4] mt-0.5">{m.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface Props {
  item: KnowledgeItem;
  category: CategoryKey;
}

export default function KnowledgeDetail({ item, category }: Props) {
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
