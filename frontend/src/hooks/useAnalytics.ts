import { useEffect, useState } from "react";
import type { AnalyticsData } from "@/types/railway";
import mockAnalytics from "@/mocks/static/analytics.json";

// 默认启用 mock（除非明确设置为 false）
const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";

// 每 8 秒更新一次数据
const UPDATE_INTERVAL = 8000;

/**
 * 生成流动数据：模拟数据不断流入的效果
 */
function generateFlowingData(base: AnalyticsData): AnalyticsData {
  // 1. Trend 数据：最右时间点数据增加，整体向左移动
  const newTrend = [...base.trend];
  const lastPoint = { ...newTrend[newTrend.length - 1] };
  
  // 当前时间点数据增加
  lastPoint.total += Math.floor(Math.random() * 3);
  lastPoint.紧急告警 += Math.floor(Math.random() * 2);
  lastPoint.重要告警 += Math.floor(Math.random() * 2);
  lastPoint.一般告警 += Math.floor(Math.random() * 2);
  
  // 移除最左，添加新时间点（模拟时间流逝）
  newTrend.shift();
  newTrend.push(lastPoint);
  
  // 2. Distribution 数据：随机微调
  const newDistribution = base.distribution.map(item => ({
    ...item,
    count: item.count + Math.floor(Math.random() * 2),
  }));
  
  // 重新计算百分比
  const totalDist = newDistribution.reduce((sum, item) => sum + item.count, 0);
  newDistribution.forEach(item => {
    item.percentage = Math.round((item.count / totalDist) * 1000) / 10;
  });
  
  // 3. LevelStats 数据：随机微调
  const newLevelStats = base.levelStats.map(item => ({
    ...item,
    count: item.count + Math.floor(Math.random() * 2),
  }));
  
  const totalLevel = newLevelStats.reduce((sum, item) => sum + item.count, 0);
  newLevelStats.forEach(item => {
    item.percentage = Math.round((item.count / totalLevel) * 1000) / 10;
  });
  
  // 4. TopDevices 数据：随机微调
  const newTopDevices = base.topDevices.map(item => ({
    ...item,
    count: item.count + Math.floor(Math.random() * 2),
  }));
  
  // 5. Summary 数据：根据新数据重新计算
  const newSummary = {
    ...base.summary,
    totalAlerts: totalLevel,
    todayAlerts: totalLevel,
    todayDetections: base.summary.todayDetections + Math.floor(Math.random() * 5),
    avgPerHour: Math.round((totalLevel / newTrend.length) * 10) / 10,
    peakHour: newTrend.reduce((max, p) => p.total > max.total ? p : max, newTrend[0]).time,
    topType: newDistribution.reduce((max, d) => d.count > max.count ? d : max, newDistribution[0]).type,
    criticalRate: Math.round((newLevelStats.find(l => l.level === "紧急告警")?.count || 0) / totalLevel * 1000) / 10,
  };
  
  // 6. Trends 数据：随机微调
  const newTrends = {
    ...base.trends,
    totalAlerts: base.trends.totalAlerts + (Math.random() > 0.5 ? 1 : -1),
    todayDetections: base.trends.todayDetections + Math.floor(Math.random() * 2),
    avgConfidence: Math.round((base.trends.avgConfidence + (Math.random() - 0.5) * 0.1) * 10) / 10,
  };
  
  // 7. Environment 数据：最右时间点数据微调，整体向左移动
  const newEnvironment = [...base.environment];
  const lastEnv = { ...newEnvironment[newEnvironment.length - 1] };
  lastEnv.temperature = Math.round((lastEnv.temperature + (Math.random() - 0.5) * 0.5) * 10) / 10;
  lastEnv.humidity = Math.max(40, Math.min(80, lastEnv.humidity + Math.floor((Math.random() - 0.5) * 3)));
  lastEnv.light = Math.max(700, Math.min(1000, lastEnv.light + Math.floor((Math.random() - 0.5) * 20)));
  
  // 移除最左，添加新时间点
  newEnvironment.shift();
  newEnvironment.push(lastEnv);
  
  return {
    trend: newTrend,
    distribution: newDistribution,
    levelStats: newLevelStats,
    topDevices: newTopDevices,
    environment: newEnvironment,
    summary: newSummary,
    trends: newTrends,
  };
}

export function useAnalytics(): { data: AnalyticsData | null; isLoading: boolean } {
  // 使用初始值函数，Mock 模式下直接返回 mock 数据
  const [data, setData] = useState<AnalyticsData | null>(() => {
    if (USE_MOCK) {
      return mockAnalytics as AnalyticsData;
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(!USE_MOCK);

  useEffect(() => {
    if (USE_MOCK) {
      // Mock 模式：定时更新数据
      const interval = setInterval(() => {
        setData(prev => prev ? generateFlowingData(prev) : mockAnalytics as AnalyticsData);
      }, UPDATE_INTERVAL);
      
      return () => clearInterval(interval);
    } else {
      // 真实 API 模式
      let cancelled = false;
      async function load() {
        try {
          const res = await fetch("/api/analytics");
          const result = await res.json();
          if (!cancelled) setData(result);
        } catch {
          // ignore
        } finally {
          if (!cancelled) setIsLoading(false);
        }
      }
      load();
      const interval = setInterval(load, UPDATE_INTERVAL);
      return () => { cancelled = true; clearInterval(interval); };
    }
  }, []);

  return { data, isLoading };
}
