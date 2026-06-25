import { useEffect, useState, useRef } from "react";
import type { RailwayEvent } from "@/types/railway";
import { getRecentEvents } from "@/services/api";
import { useSSE } from "./useSSE";

interface UseEventsReturn {
  events: RailwayEvent[];
  setEvents: React.Dispatch<React.SetStateAction<RailwayEvent[]>>;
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

    setEvents((prev) => {
      const additions: RailwayEvent[] = [];
      const updateById = new Map<string, RailwayEvent>();

      for (const e of sseEvents) {
        if (processedIds.current.has(e.alarm_id)) {
          updateById.set(e.alarm_id, e);
        } else {
          processedIds.current.add(e.alarm_id);
          additions.push(e);
        }
      }

      const merged = prev.map((e) => updateById.get(e.alarm_id) ?? e);
      // Remove any updates that were applied to events no longer in the window;
      // they will be picked up on the next /api/events/recent refresh if needed.
      return [...additions, ...merged].slice(0, 200);
    });
  }, [sseEvents]);

  return {
    events,
    setEvents,
    latestEvent: events[0] ?? null,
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
