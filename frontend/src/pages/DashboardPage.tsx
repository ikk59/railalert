import { useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import StatusLight from "@/components/ui/StatusLight";
import KpiCard from "@/components/ui/KpiCard";
import AreaTrendChart from "@/components/ui/AreaTrendChart";
import RoseChart from "@/components/ui/RoseChart";
import PyramidChart from "@/components/ui/PyramidChart";
import TopDeviceChart from "@/components/ui/TopDeviceChart";
import EnvTrendChart from "@/components/ui/EnvTrendChart";
import RailwayMap from "@/components/ui/RailwayMap";
import AgentStatusBar from "@/features/agents/AgentStatusBar";
import { AGENTS_BY_ID } from "@/features/agents/constants";
import { LEVEL_COLORS } from "@/types/railway";
import type { AgentStats, RailwayEvent } from "@/types/railway";
import { useEvents, useDeviceList } from "@/hooks/useEvents";
import { useAnalytics } from "@/hooks/useAnalytics";
import { getAgentStats } from "@/services/api";
import { formatTime } from "@/utils/format";

export default function DashboardPage() {
  const { events, isLoading, connStatus } = useEvents();
  const devices = useDeviceList(events);
  const { data: analytics } = useAnalytics();
  const [agentStats, setAgentStats] = useState<AgentStats | null>(null);

  useEffect(() => {
    getAgentStats().then(setAgentStats).catch(() => {});
  }, []);

  const kpis = useMemo(() => {
    const nodeCount = new Set(events.map((e) => e.device_id)).size;
    const avgConfidence = events.length > 0
      ? (events.reduce((sum, e) => sum + e.confidence, 0) / events.length).toFixed(3)
      : "0.000";
    return { nodeCount, avgConfidence };
  }, [events]);

  const alertFeed = useMemo(() => {
    return events.slice(0, 10);
  }, [events]);

  return (
    <div>
      <PageHeader
        code="01 · COCKPIT"
        title="铁路智能体驾驶舱"
        count={`${kpis.nodeCount} NODES · ${kpis.avgConfidence} CONF`}
      />

      {/* 顶部 KPI 区域 */}
      {analytics && (
        <div className="grid grid-cols-5 gap-3 mb-3">
          <KpiCard
            code="DETECT"
            label="今日检测次数"
            value={analytics.summary.todayDetections.toString()}
            unit="次"
            tone="cyan"
          />
          <KpiCard
            code="ALERT"
            label="今日告警数"
            value={analytics.summary.todayAlerts.toString()}
            unit="起"
            tone="red"
          />
          <KpiCard
            code="ONLINE"
            label="在线设备数"
            value={analytics.summary.onlineDevices.toString()}
            unit={`/ ${analytics.summary.totalDevices}`}
            tone="emerald"
          />
          <KpiCard
            code="RATE"
            label="设备在线率"
            value={analytics.summary.onlineRate.toString()}
            unit="%"
            tone="emerald"
          />
          <KpiCard
            code="CONF"
            label="平均置信度"
            value={analytics.summary.avgConfidence.toFixed(3)}
            unit=""
            tone="amber"
          />
        </div>
      )}

      <AgentStatusBar stats={agentStats} />

      {/* 中间主体区域：左-中-右 */}
      <div className="grid grid-cols-12 gap-3 mb-3">
        {/* 左侧 */}
        <div className="col-span-3 flex flex-col gap-3">
          {analytics && <PyramidChart data={analytics.levelStats} />}
          {analytics && <RoseChart data={analytics.distribution} />}
        </div>

        {/* 中间：线路态势 + 实时告警流 + 环境参数 */}
        <div className="col-span-6 flex flex-col gap-3">
          <RailwayMap events={events} />

          <Panel
            title="实时告警流"
            code="ALERT FEED"
            className="h-48"
            right={
              <span className={connStatus === "connected" ? "text-[#10b981]" : "text-[#64748b]"}>
                {connStatus === "connected" ? "● LIVE" : "○ OFFLINE"}
              </span>
            }
          >
            <ul className="flex flex-col divide-y divide-[#2e4470] overflow-y-auto h-full">
              {alertFeed.map((a, i) => {
                const c = LEVEL_COLORS[a.alarm_level] || { dot: "#64748B" };
                return (
                  <li
                    key={a.alarm_id}
                    className={`flex items-center justify-between py-2 px-1 ${i === 0 ? "anim-blink-row" : ""}`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: c.dot }} />
                      <span className="font-mono text-[11px] text-[#9ca3af] truncate">{a.install_position}</span>
                      <span className="font-mono text-[11px] text-[#64748b] truncate">{a.foreign_body_type}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <AgentDots event={a} />
                      <span className="font-mono text-[10px] tabular-nums text-[#64748b]">
                        {formatTime(a.timestamp)}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          {isLoading ? (
            <Panel title="环境参数趋势" code="ENV · T/H/L" className="h-48" right={<span>近 20 条</span>}>
              <div className="h-full flex items-center justify-center text-[#64748b] text-xs">加载中...</div>
            </Panel>
          ) : (
            analytics && <EnvTrendChart data={analytics.environment} />
          )}
        </div>

        {/* 右侧 */}
        <div className="col-span-3 flex flex-col gap-3">
          {analytics && <TopDeviceChart data={analytics.topDevices} className="h-64" />}
          <Panel title="设备状态面板" code={`DEVICE · ${devices.length}`} className="h-64">
            <ul className="flex flex-col gap-2 overflow-y-auto h-full">
              {devices.map((d) => (
                <li key={d.device_id} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] text-[#9ca3af] truncate">{d.device_name}</span>
                    <span className="font-mono text-[10px] text-[#64748b]">{d.device_id}</span>
                  </span>
                  <StatusLight tone={d.device_status === "online" ? "emerald" : "red"} size={7} />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      {/* 底部趋势区域 */}
      {analytics && (
        <div className="grid grid-cols-1 gap-3">
          <AreaTrendChart data={analytics.trend} />
        </div>
      )}
    </div>
  );
}

function AgentDots({ event }: { event: RailwayEvent }) {
  const agentIds = ["perception", "knowledge", "risk", "decision"];
  const subDecisions = event.sub_decisions ?? [];

  return (
    <span className="flex items-center gap-0.5" title="Agent 处理状态">
      {agentIds.map((id) => {
        const agent = AGENTS_BY_ID[id];
        const processed = subDecisions.some((sd) => sd.agent_id === id) || event.agent_source === "orchestrator";
        return (
          <span
            key={id}
            className="w-1.5 h-1.5 rounded-full"
            style={{
              background: processed ? agent?.color ?? "#64748b" : "#2e4470",
              opacity: processed ? 1 : 0.4,
            }}
            title={agent?.name ?? id}
          />
        );
      })}
    </span>
  );
}
