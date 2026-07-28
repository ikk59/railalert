import { useMemo, useState } from "react";
import type { RailwayEvent } from "@/types/railway";
import { LEVEL_COLORS, LEVEL_LABEL } from "@/types/railway";
import { ACTION_LABELS, REVIEW_STATUS_LABELS } from "./constants";
import { formatTime } from "@/utils/format";
import { ChevronDown, ChevronRight } from "lucide-react";

interface Props {
  alerts: RailwayEvent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

interface SectionGroup {
  section: string;
  devices: Map<string, RailwayEvent[]>;
  total: number;
  pending: number;
}

export default function AlertGroupList({ alerts, selectedId, onSelect }: Props) {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [expandedDevices, setExpandedDevices] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    const sectionMap = new Map<string, Map<string, RailwayEvent[]>>();
    
    for (const alert of alerts) {
      const section = alert.rail_section || "未分区段";
      const device = alert.device_id || "未知设备";
      
      if (!sectionMap.has(section)) {
        sectionMap.set(section, new Map());
      }
      const deviceMap = sectionMap.get(section)!;
      
      if (!deviceMap.has(device)) {
        deviceMap.set(device, []);
      }
      deviceMap.get(device)!.push(alert);
    }
    
    const result: SectionGroup[] = [];
    for (const [section, deviceMap] of sectionMap.entries()) {
      let total = 0;
      let pending = 0;
      for (const alerts of deviceMap.values()) {
        total += alerts.length;
        pending += alerts.filter(a => a.review_status === "pending_review").length;
      }
      result.push({ section, devices: deviceMap, total, pending });
    }
    
    result.sort((a, b) => a.section.localeCompare(b.section));
    return result;
  }, [alerts]);

  const toggleSection = (section: string) => {
    setExpandedSections(prev => {
      const next = new Set(prev);
      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }
      return next;
    });
  };

  const toggleDevice = (key: string) => {
    setExpandedDevices(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  if (groups.length === 0) {
    return (
      <div className="py-8 text-center text-[#64748b] text-xs font-mono">
        无匹配告警
      </div>
    );
  }

  return (
    <div className="overflow-y-auto font-mono text-xs" style={{ maxHeight: "calc(100vh - 320px)" }}>
      {groups.map(group => {
        const sectionKey = group.section;
        const isSectionExpanded = expandedSections.has(sectionKey);
        
        return (
          <div key={sectionKey} className="mb-2">
            <div
              className="flex items-center gap-2 px-2 py-1.5 bg-[#f8fafc] border border-[#e2e8f0] cursor-pointer hover:bg-[#f1f5f9] transition-colors"
              style={{ borderRadius: 4 }}
              onClick={() => toggleSection(sectionKey)}
            >
              {isSectionExpanded ? (
                <ChevronDown size={12} className="text-[#64748b]" />
              ) : (
                <ChevronRight size={12} className="text-[#64748b]" />
              )}
              <span className="text-[13px] font-semibold text-[#0f172a]">{group.section}</span>
              <span className="text-[13px] text-[#64748b]">
                ({group.total} 条告警)
              </span>
              {group.pending > 0 && (
                <span className="ml-auto px-1.5 py-0.5 text-[12px] bg-[#0066ff]/20 text-[#0066ff] border border-[#0066ff]/40" style={{ borderRadius: 3 }}>
                  {group.pending} 待审
                </span>
              )}
            </div>

            {isSectionExpanded && (
              <div className="ml-4 mt-1 space-y-1">
                {Array.from(group.devices.entries()).map(([deviceId, deviceAlerts]) => {
                  const deviceKey = `${sectionKey}:${deviceId}`;
                  const isDeviceExpanded = expandedDevices.has(deviceKey);
                  const devicePending = deviceAlerts.filter(a => a.review_status === "pending_review").length;
                  
                  return (
                    <div key={deviceKey}>
                      <div
                        className="flex items-center gap-2 px-2 py-1 cursor-pointer hover:bg-[#f1f5f9] transition-colors"
                        style={{ borderRadius: 3 }}
                        onClick={() => toggleDevice(deviceKey)}
                      >
                        {isDeviceExpanded ? (
                          <ChevronDown size={10} className="text-[#64748b]" />
                        ) : (
                          <ChevronRight size={10} className="text-[#64748b]" />
                        )}
                        <span className="text-[13px] text-[#475569]">{deviceId}</span>
                        <span className="text-[13px] text-[#64748b]">
                          ({deviceAlerts.length})
                        </span>
                        {devicePending > 0 && (
                          <span className="ml-auto px-1.5 py-0.5 text-[12px] bg-[#0066ff]/10 text-[#0066ff]" style={{ borderRadius: 2 }}>
                            {devicePending} 待审
                          </span>
                        )}
                      </div>

                      {isDeviceExpanded && (
                        <div className="ml-4 mt-0.5 space-y-0.5">
                          {deviceAlerts.map(alert => {
                            const c = LEVEL_COLORS[alert.alarm_level] || { dot: "#64748B", text: "#64748B" };
                            const isSelected = selectedId === alert.alarm_id;
                            const agentInfo = alert.agent_action ? ACTION_LABELS[alert.agent_action] : null;
                            const reviewInfo = alert.review_status ? REVIEW_STATUS_LABELS[alert.review_status] : null;
                            
                            return (
                              <div
                                key={alert.alarm_id}
                                onClick={() => onSelect(alert.alarm_id)}
                                className={`flex items-center gap-2 px-2 py-1.5 cursor-pointer transition-colors ${
                                  isSelected
                                    ? "bg-[#0066ff]/10 border-l-2 border-l-[#0066ff]"
                                    : alert.review_status === "pending_review"
                                    ? "hover:bg-[#0066ff]/[0.03] border-l-2 border-l-[#0066ff]/40"
                                    : "hover:bg-[#f1f5f9]"
                                }`}
                                style={{ borderRadius: 2 }}
                              >
                                <span className="text-[13px] text-[#475569] tabular-nums">
                                  {formatTime(alert.timestamp)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: c.dot }} />
                                  <span style={{ color: c.text }} className="text-[13px]">
                                    {LEVEL_LABEL[alert.alarm_level] || alert.alarm_level}
                                  </span>
                                </span>
                                {agentInfo ? (
                                  <span className="inline-flex items-center gap-1" style={{ color: agentInfo.color }}>
                                    {agentInfo.icon}
                                    <span className="text-[13px]">{agentInfo.label}</span>
                                  </span>
                                ) : (
                                  <span className="text-[#64748b] text-[13px]">—</span>
                                )}
                                <span className="text-[13px] tabular-nums text-[#475569]">
                                  {((alert.agent_confidence ?? alert.confidence) * 100).toFixed(0)}%
                                </span>
                                {reviewInfo ? (
                                  <span
                                    className="text-[13px] px-1.5 py-0.5 border"
                                    style={{ borderColor: `${reviewInfo.color}40`, color: reviewInfo.color }}
                                  >
                                    {reviewInfo.label}
                                  </span>
                                ) : (
                                  <span className="text-[#64748b] text-[13px]">—</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
