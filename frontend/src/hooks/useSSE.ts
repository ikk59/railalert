import { useEffect, useRef, useState } from "react";
import type { RailwayEvent, ConnStatus } from "@/types/railway";

const SSE_URL = "/api/stream";
const RECONNECT_DELAY = 3000;
const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";

interface UseSSEReturn {
  status: ConnStatus;
  events: RailwayEvent[];
  latestEvent: RailwayEvent | null;
}

export function useSSE(): UseSSEReturn {
  const [status, setStatus] = useState<ConnStatus>(USE_MOCK ? "connected" : "disconnected");
  const [events, setEvents] = useState<RailwayEvent[]>([]);
  const [latestEvent, setLatestEvent] = useState<RailwayEvent | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (USE_MOCK) return;

    const connect = () => {
      if (esRef.current) return;

      setStatus("connecting");
      const es = new EventSource(SSE_URL);
      esRef.current = es;

      es.onopen = () => {
        setStatus("connected");
      };

      es.onmessage = (e) => {
        try {
          const data: RailwayEvent = JSON.parse(e.data);
          setEvents((prev) => {
            const idx = prev.findIndex((item) => item.alarm_id === data.alarm_id);
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = data;
              return updated;
            }
            return [data, ...prev];
          });
          setLatestEvent(data);
        } catch {
          // skip malformed
        }
      };

      es.onerror = () => {
        setStatus("disconnected");
        es.close();
        esRef.current = null;
        reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY);
      };
    };

    connect();

    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      esRef.current?.close();
      esRef.current = null;
    };
  }, []);

  return { status, events, latestEvent };
}
