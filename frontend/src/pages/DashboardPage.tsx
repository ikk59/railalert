import { useMemo } from "react";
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
import KpiCard from "@/components/ui/KpiCard";
import Panel from "@/components/ui/Panel";
import StatusLight from "@/components/ui/StatusLight";
import AlertTrendChart from "@/components/ui/AlertTrendChart";
import ForeignBodyDistributionChart from "@/components/ui/ForeignBodyDistributionChart";
import AlertLevelPieChart from "@/components/ui/AlertLevelPieChart";
import { LEVEL_COLORS } from "@/types/railway";
import { useEvents, useDeviceList } from "@/hooks/useEvents";
import { useAnalytics } from "@/hooks/useAnalytics";

function formatTime(ts: number) {
  return new Date(ts * 1000).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function DashboardPage() {
  const { events, latestEvent, isLoading, connStatus } = useEvents();
  const devices = useDeviceList(events);
  const { data: analytics } = useAnalytics();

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

  return (
    <div>
      <PageHeader
        code="01 · DASHBOARD"
        title="实时监控大屏"
        count={`${kpis.nodeCount} NODES · ${kpis.avgConfidence} CONF`}
      />

      <div className="grid grid-cols-4 gap-3 mb-3">
        <KpiCard code="NODES" label="传感器节点数" value={kpis.nodeCount.toString()} unit="个" tone="cyan" />
        <KpiCard code="HEALTH" label="系统健康度" value={kpis.healthRate} unit="%" tone="emerald" />
        <KpiCard code="ALERTS" label="未处理告警数" value={kpis.unconfirmedAlerts.toString()} unit="起" tone="red" />
        <KpiCard code="CONF" label="平均置信度" value={kpis.avgConfidence} unit="" tone="amber" />
      </div>

      {analytics && (
        <div className="grid grid-cols-4 gap-3 mb-3">
          <KpiCard code="TOTAL" label="总告警数" value={analytics.summary.totalAlerts.toString()} unit="起" tone="cyan" />
          <KpiCard code="AVG/H" label="每小时均告警" value={analytics.summary.avgPerHour.toString()} unit="起" tone="amber" />
          <KpiCard code="PEAK" label="高峰时段" value={analytics.summary.peakHour} unit="" tone="red" />
          <KpiCard code="CRITICAL" label="紧急告警占比" value={analytics.summary.criticalRate.toString()} unit="%" tone="red" />
        </div>
      )}

      {analytics && (
        <div className="grid grid-cols-3 gap-3 mb-3">
          <AlertTrendChart data={analytics.trend} className="col-span-2" />
          <ForeignBodyDistributionChart data={analytics.distribution} />
        </div>
      )}

      {analytics && (
        <div className="grid grid-cols-3 gap-3 mb-3">
          <AlertLevelPieChart data={analytics.levelStats} className="col-span-1" />
          <Panel title="数据分析摘要" code="SUMMARY" className="col-span-2 h-64">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-[#64748b] mb-2">主要威胁</div>
                <div className="font-mono text-[#E5E7EB] text-lg">{analytics.summary.topType}</div>
                <div className="text-[#64748b] mt-1">占比最高，需重点关注</div>
              </div>
              <div>
                <div className="text-[#64748b] mb-2">高发时段</div>
                <div className="font-mono text-[#E5E7EB] text-lg">{analytics.summary.peakHour}</div>
                <div className="text-[#64748b] mt-1">建议加强巡检排班</div>
              </div>
              <div>
                <div className="text-[#64748b] mb-2">紧急告警率</div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-[#1A2F50] rounded overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        width: `${analytics.summary.criticalRate}%`,
                        backgroundColor: analytics.summary.criticalRate > 30 ? "#ef4444" : "#f59e0b",
                      }}
                    />
                  </div>
                  <span className="font-mono text-[#E5E7EB]">{analytics.summary.criticalRate}%</span>
                </div>
              </div>
              <div>
                <div className="text-[#64748b] mb-2">系统状态</div>
                <div className="font-mono text-[#10b981] text-lg">正常</div>
                <div className="text-[#64748b] mt-1">所有监测点在线</div>
              </div>
            </div>
          </Panel>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 mb-3">
        <Panel title="环境参数趋势" code="ENV · T/H/L" className="col-span-2 h-64" right={<span>近 20 条</span>}>
          {isLoading ? (
            <div className="h-full flex items-center justify-center text-[#64748b] text-xs">加载中...</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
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
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Panel title="AI 视觉分析矩阵" code="CV · v2.1.0" className="col-span-2 h-56">
          {latestEvent ? (
            <div className="h-full flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-[#64748b] mb-1">异物类型</div>
                  <div className="font-mono text-[#E5E7EB]">{latestEvent.foreign_body_type || "—"}</div>
                </div>
                <div>
                  <div className="text-[#64748b] mb-1">异物尺寸</div>
                  <div className="font-mono text-[#E5E7EB]">{latestEvent.foreign_body_size || "—"}</div>
                </div>
                <div>
                  <div className="text-[#64748b] mb-1">异物位置</div>
                  <div className="font-mono text-[#E5E7EB]">{latestEvent.foreign_body_position || "—"}</div>
                </div>
              </div>
              <div>
                <div className="text-[#64748b] text-xs mb-1">置信度</div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-[#1A2F50] rounded overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${latestEvent.confidence * 100}%`,
                        backgroundColor: latestEvent.confidence > 0.9 ? "#10B981" : latestEvent.confidence > 0.7 ? "#F59E0B" : "#EF4444",
                      }}
                    />
                  </div>
                  <span className="font-mono text-xs text-[#E5E7EB]">{(latestEvent.confidence * 100).toFixed(1)}%</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-[#64748b] mb-1">温度</div>
                  <div className="font-mono text-[#E5E7EB]">{latestEvent.env_temperature}℃</div>
                </div>
                <div>
                  <div className="text-[#64748b] mb-1">湿度</div>
                  <div className="font-mono text-[#E5E7EB]">{latestEvent.env_humidity}</div>
                </div>
                <div>
                  <div className="text-[#64748b] mb-1">光照</div>
                  <div className="font-mono text-[#E5E7EB]">{latestEvent.light_intensity}</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-[#64748b] text-xs">暂无数据</div>
          )}
        </Panel>

        <Panel title="设备状态面板" code={`DEVICE · ${devices.length}`} className="h-56">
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
  );
}
