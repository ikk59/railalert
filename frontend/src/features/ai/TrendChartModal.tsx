import { X, TrendingUp, BarChart2 } from "lucide-react";
import ReactECharts from "echarts-for-react";
import type { TrendDataPoint } from "@/types/railway";

interface TrendChartModalProps {
  data: {
    period: string;
    total: number;
    avgPerHour: number;
    peakHour: string;
    trend: TrendDataPoint[];
  };
  onClose: () => void;
}

export default function TrendChartModal({ data, onClose }: TrendChartModalProps) {
  const option = {
    tooltip: {
      trigger: "axis",
      backgroundColor: "#0f172a",
      borderColor: "#334155",
      textStyle: { color: "#e2e8f0", fontSize: 12 },
    },
    legend: {
      data: ["紧急告警", "重要告警", "一般告警"],
      bottom: 0,
      textStyle: { color: "#94a3b8", fontSize: 11 },
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
    },
    grid: { top: 10, right: 10, left: 40, bottom: 40 },
    xAxis: {
      type: "category",
      data: data.trend.map((d) => d.time),
      axisLine: { lineStyle: { color: "#334155" } },
      axisLabel: { color: "#64748b", fontSize: 10 },
      axisTick: { show: false },
    },
    yAxis: {
      type: "value",
      axisLine: { show: false },
      axisLabel: { color: "#64748b", fontSize: 10 },
      splitLine: { lineStyle: { color: "#1e293b", type: "dashed" } },
    },
    series: [
      {
        name: "紧急告警",
        type: "line",
        stack: "total",
        smooth: true,
        symbol: "none",
        lineStyle: { color: "#f43f5e", width: 2 },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(244, 63, 94, 0.6)" },
              { offset: 1, color: "rgba(244, 63, 94, 0)" },
            ],
          },
        },
        data: data.trend.map((d) => d["紧急告警"]),
      },
      {
        name: "重要告警",
        type: "line",
        stack: "total",
        smooth: true,
        symbol: "none",
        lineStyle: { color: "#f59e0b", width: 2 },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(245, 158, 11, 0.6)" },
              { offset: 1, color: "rgba(245, 158, 11, 0)" },
            ],
          },
        },
        data: data.trend.map((d) => d["重要告警"]),
      },
      {
        name: "一般告警",
        type: "line",
        stack: "total",
        smooth: true,
        symbol: "none",
        lineStyle: { color: "#3b82f6", width: 2 },
        areaStyle: {
          color: {
            type: "linear",
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: "rgba(59, 130, 246, 0.6)" },
              { offset: 1, color: "rgba(59, 130, 246, 0)" },
            ],
          },
        },
        data: data.trend.map((d) => d["一般告警"]),
      },
    ],
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="flex h-[80vh] max-h-[600px] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#334155] bg-[#0f172a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1e293b] bg-[#1e293b] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg border border-[#0066ff]/30 bg-[#0066ff]/10 p-2 text-[#0066ff]">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-white">
                工具调用数据解析 · get_trend_data
                <span className="rounded border border-[#0066ff]/30 bg-[#0f172a] px-2 py-0.5 font-mono text-xs text-[#0066ff]">
                  period: {data.period}
                </span>
              </h3>
              <p className="font-mono text-xs text-[#64748b]">
                告警发生频率趋势 (最高峰值: {data.peakHour})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748b] transition-colors hover:bg-[#334155] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="mb-6 grid grid-cols-3 gap-4 font-mono">
            <div className="rounded-xl border border-[#1e293b] bg-[#0f172a]/60 p-4">
              <span className="mb-1 block text-xs text-[#64748b]">告警总数 (Total)</span>
              <span className="text-2xl font-black text-[#0066ff]">{data.total}</span>
              <span className="ml-1 text-[10px] text-[#64748b]">起</span>
            </div>
            <div className="rounded-xl border border-[#1e293b] bg-[#0f172a]/60 p-4">
              <span className="mb-1 block text-xs text-[#64748b]">均每小时 (Avg/Hour)</span>
              <span className="text-2xl font-black text-emerald-400">{data.avgPerHour}</span>
              <span className="ml-1 text-[10px] text-[#64748b]">次</span>
            </div>
            <div className="rounded-xl border border-[#1e293b] bg-[#0f172a]/60 p-4">
              <span className="mb-1 block text-xs text-[#64748b]">峰值时段 (Peak Hour)</span>
              <span className="mt-1 block text-base font-bold text-amber-400">{data.peakHour}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#1e293b] bg-[#0f172a]/80 p-4">
            <h4 className="mb-4 flex items-center justify-between text-xs font-semibold text-[#94a3b8]">
              <span className="flex items-center gap-1.5">
                <BarChart2 className="h-4 w-4 text-cyan-400" />
                告警等级分布趋势图
              </span>
            </h4>
            <div className="h-64 w-full">
              <ReactECharts option={option} style={{ height: "100%", width: "100%" }} />
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#1e293b] bg-[#1e293b] px-6 py-3">
          <button
            onClick={onClose}
            className="rounded-lg bg-[#0066ff] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0052cc]"
          >
            关闭预览
          </button>
        </div>
      </div>
    </div>
  );
}
