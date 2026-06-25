import { useEffect, useState, useRef } from "react";
import type { RailwayEvent } from "@/types/railway";
import { getRecentEvents } from "@/services/api";
import { useSSE } from "./useSSE";

interface UseEventsReturn {
  events: RailwayEvent[];
  latestEvent: RailwayEvent | null;
  isLoading: boolean;
  error: string | null;
  connStatus: ReturnType<typeof useSSE>["status"];
}

export function useEvents(): UseEventsReturn {
  const [events, setEvents] = useState<RailwayEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const processedIds = useRef<Set<string>>(new Set());
  const initialLoaded = useRef(false);

  const { status: connStatus, events: sseEvents } = useSSE();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await getRecentEvents();
        if (!cancelled) {
          setEvents(data);
          data.forEach((e) => processedIds.current.add(e.alarm_id));
          initialLoaded.current = true;
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!initialLoaded.current || sseEvents.length === 0) return;
    const newOnes = sseEvents.filter((e) => !processedIds.current.has(e.alarm_id));
    if (newOnes.length === 0) return;
    newOnes.forEach((e) => processedIds.current.add(e.alarm_id));
    setEvents((prev) => [...newOnes, ...prev].slice(0, 200));
  }, [sseEvents]);

  const latestEvent = events[0] ?? null;

  return {
    events,
    latestEvent,
    isLoading,
    error,
    connStatus,
  };
}

export function useDeviceList(events: RailwayEvent[]) {
  const map = new Map<string, RailwayEvent>();
  for (const e of events) {
    if (!map.has(e.device_id) || e.timestamp > map.get(e.device_id)!.timestamp) {
      map.set(e.device_id, e);
    }
  }
  return Array.from(map.values());
}
