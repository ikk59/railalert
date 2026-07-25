import { useEffect, useState } from "react";
import type { AnalyticsData } from "@/types/railway";

// 每 8 秒轮询一次后端聚合数据
const UPDATE_INTERVAL = 8000;

export function useAnalytics(): { data: AnalyticsData | null; isLoading: boolean } {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/analytics");
        const result = await res.json();
        if (!cancelled) setData(result);
      } catch {
        // ignore transient fetch errors; next poll retries
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    const interval = setInterval(load, UPDATE_INTERVAL);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  return { data, isLoading };
}
