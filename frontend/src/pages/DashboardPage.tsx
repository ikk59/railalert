import { useEffect, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import StatusLight from "@/components/ui/StatusLight";
import KpiCardWithTrend from "@/components/ui/KpiCardWithTrend";
import AreaTrendChart from "@/components/ui/AreaTrendChart";
import RoseChart from "@/components/ui/RoseChart";
import PyramidChart from "@/components/ui/PyramidChart";
import TopDeviceChart from "@/components/ui/TopDeviceChart";
import { LEVEL_COLORS } from "@/types/railway";
import type { AgentStats } from "@/types/railway";
import { useEvents, useDeviceList } from "@/hooks/useEvents";
import { useAnalytics } from "@/hooks/useAnalytics";
import { getAgentStats } from "@/services/api";
import { Bot, Clock, CheckCircle, XCircle, Eye } from "lucide-react";

function formatTime(ts: number) {
  return new Date(ts * 1000).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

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
    const onlineCount = devices.filter((d) => d.device_status === "online").length;
    const healthRate = devices.length > 0 ? ((onlineCount / devices.length) * 100).toFixed(1) : "0.0";
    const unconfirmedAlerts = events.filter((e) => e.alarm_status === "未确认").length;
    const avgConfidence = events.length > 0
      ? (events.reduce((sum, e) => sum + e.confidence, 0) / events.length).toFixed(3)
      : "0.000";
    return { nodeCount, healthRate, unconfirmedAlerts, avgConfidence };
  }, [events, devices]);

  const chartData = useMemo(() => {
    return events.slice(0, 20).reverse().map((e) => ({
      time: formatTime(e.timestamp),
      temperature: parseFloat(e.env_temperature) || 0,
      humidity: parseFloat(e.env_humidity) || 0,
      light: parseInt(e.light_intensity) || 0,
      confidence: e.confidence,
    }));
  }, [events]);

  const alertFeed = useMemo(() => {
    return events.slice(0, 10);
  }, [events]);

  // 使用 analytics 的环境数据（会流动），如果没有则使用 events 数据
  const envData = analytics?.environment || chartData;

  return (
    <div>
      <PageHeader
        code="01 · DASHBOARD"
        title="实时监控大屏"
        count={`${kpis.nodeCount} NODES · ${kpis.avgConfidence} CONF`}
      />

      {/* 顶部 KPI 区域 */}
      {analytics && (
        <div className="grid grid-cols-5 gap-3 mb-3">
          <KpiCardWithTrend
            code="DETECT"
            label="今日检测次数"
            value={analytics.summary.todayDetections.toString()}
            unit="次"
            tone="cyan"
            trend={analytics.trends.todayDetections}
          />
          <KpiCardWithTrend
            code="ALERT"
            label="今日告警数"
            value={analytics.summary.todayAlerts.toString()}
            unit="起"
            tone="red"
            trend={analytics.trends.totalAlerts}
          />
          <KpiCardWithTrend
            code="ONLINE"
            label="在线设备数"
            value={analytics.summary.onlineDevices.toString()}
            unit={`/ ${analytics.summary.totalDevices}`}
            tone="emerald"
            trend={analytics.trends.onlineDevices}
          />
          <KpiCardWithTrend
            code="RATE"
            label="设备在线率"
            value={analytics.summary.onlineRate.toString()}
            unit="%"
            tone="emerald"
            trend={analytics.trends.onlineRate}
          />
          <KpiCardWithTrend
            code="CONF"
            label="平均置信度"
            value={analytics.summary.avgConfidence.toFixed(3)}
            unit=""
            tone="amber"
            trend={analytics.trends.avgConfidence}
          />
        </div>
      )}

      {/* Agent 状态栏 */}
      {agentStats && (
        <div className="flex items-center gap-3 mb-3">
          <div className="flex-1 flex items-center gap-4 px-4 py-2 border border-[#2e4470] bg-[#1c2d4a] font-mono text-[11px]">
            <div className="flex items-center gap-1.5 text-[#06b6d4]">
              <Bot size={14} />
              <span className="uppercase tracking-wider">Agent</span>
            </div>
            <span className="text-[#64748b]">|</span>
            <div className="flex items-center gap-1.5 text-[#9ca3af]">
              <span>今日分析</span>
              <span className="text-[#e5e7eb] font-semibold">{agentStats.today_total}</span>
            </div>
            <span className="text-[#64748b]">|</span>
            <div className="flex items-center gap-1.5 text-[#06b6d4]">
              <Clock size={12} />
              <span>待审批</span>
              <span className="font-semibold">{agentStats.pending_review}</span>
            </div>
            <span className="text-[#64748b]">|</span>
            <div className="flex items-center gap-1 text-[#10b981]">
              <CheckCircle size={11} />
              <span>{agentStats.approved}</span>
            </div>
            <div className="flex items-center gap-1 text-[#f59e0b]">
              <XCircle size={11} />
              <span>{agentStats.overridden}</span>
            </div>
            <div className="flex items-center gap-1 text-[#64748b]">
              <Eye size={11} />
              <span>{agentStats.dismissed}</span>
            </div>
            <span className="text-[#64748b]">|</span>
            <div className="text-[#9ca3af]">
              AI 占比 <span className="text-[#e5e7eb]">
                {agentStats.today_total > 0
                  ? ((agentStats.ai_count / agentStats.today_total) * 100).toFixed(0)
                  : 0}%
              </span>
            </div>
            <span className="text-[#64748b]">|</span>
            <div className="text-[#9ca3af]">
              平均置信度 <span className="text-[#e5e7eb]">{(agentStats.avg_confidence * 100).toFixed(0)}%</span>
            </div>
          </div>
        </div>
      )}

      {/* 中间主体区域：左-中-右 */}
      <div className="grid grid-cols-12 gap-3 mb-3">
        {/* 左侧 */}
        <div className="col-span-3 flex flex-col gap-3">
          {analytics && <PyramidChart data={analytics.levelStats} />}
          {analytics && <RoseChart data={analytics.distribution} />}
        </div>

        {/* 中间：实时告警流 + 环境参数 */}
        <div className="col-span-6 flex flex-col gap-3">
          <Panel
            title="实时告警流"
            code="ALERT FEED"
            className="h-64"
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
                    <span className="font-mono text-[10px] tabular-nums text-[#64748b] shrink-0">
                      {formatTime(a.timestamp)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="环境参数趋势" code="ENV · T/H/L" className="h-64" right={<span>近 20 条</span>}>
            {isLoading ? (
              <div className="h-full flex items-center justify-center text-[#64748b] text-xs">加载中...</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={envData}>
                  <defs>
                    <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorHumidity" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2E4470" />
                  <XAxis dataKey="time" stroke="#64748B" fontSize={10} />
                  <YAxis yAxisId="left" stroke="#64748B" fontSize={10} />
                  <YAxis yAxisId="right" orientation="right" stroke="#64748B" fontSize={10} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#1A2F50", border: "1px solid #2E4470", fontSize: 11 }}
                    labelStyle={{ color: "#9CA3AF" }}
                  />
                  <Area yAxisId="left" type="monotone" dataKey="temperature" stroke="#06B6D4" fillOpacity={1} fill="url(#colorTemp)" name="温度(℃)" />
                  <Area yAxisId="left" type="monotone" dataKey="humidity" stroke="#10B981" fillOpacity={1} fill="url(#colorHumidity)" name="湿度(%)" />
                  <Area yAxisId="right" type="monotone" dataKey="light" stroke="#F59E0B" fill="none" name="光照(lux)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </Panel>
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
