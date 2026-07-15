import { useEffect, useState } from "react";
import type { AnalyticsData } from "@/types/railway";
import mockAnalytics from "@/mocks/static/analytics.json";

const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";

export function useAnalytics(): { data: AnalyticsData | null; isLoading: boolean } {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        let result: AnalyticsData;
        if (USE_MOCK) {
          await new Promise((r) => setTimeout(r, 300));
          result = mockAnalytics as AnalyticsData;
        } else {
          const res = await fetch("/api/analytics");
          result = await res.json();
        }
        if (!cancelled) setData(result);
      } catch {
        // ignore
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  return { data, isLoading };
}
