import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { RailwayEvent, ConnStatus, PipelineProgressEvent } from "@/types/railway";

const SSE_URL = "/api/stream";
const RECONNECT_DELAY = 3000;

interface SSEContextValue {
  status: ConnStatus;
  events: RailwayEvent[];
  pipelineProgress: Record<string, PipelineProgressEvent[]>;
}

const SSEContext = createContext<SSEContextValue | null>(null);

export function SSEProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ConnStatus>("disconnected");
  const [events, setEvents] = useState<RailwayEvent[]>([]);
  const [pipelineProgress, setPipelineProgress] = useState<Record<string, PipelineProgressEvent[]>>({});
  const esRef = useRef<EventSource | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const connect = () => {
      if (esRef.current) return;

      setStatus("connecting");
      const es = new EventSource(SSE_URL);
      esRef.current = es;

      es.onopen = () => setStatus("connected");

      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === "agent_pipeline_progress") {
            const prog: PipelineProgressEvent = {
              alarm_id: data.alarm_id,
              agent_id: data.agent_id,
              agent_name: data.agent_name,
              duration_ms: data.duration_ms,
              status: data.status,
            };
            setPipelineProgress((prev) => {
              const list = prev[data.alarm_id] ?? [];
              return { ...prev, [data.alarm_id]: [...list, prog] };
            });
            return;
          }
          const ev: RailwayEvent = data;
          setEvents((prev) => {
            const idx = prev.findIndex((item) => item.alarm_id === ev.alarm_id);
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = ev;
              return updated;
            }
            return [ev, ...prev];
          });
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

  return (
    <SSEContext.Provider value={{ status, events, pipelineProgress }}>
      {children}
    </SSEContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSSE(): SSEContextValue {
  const ctx = useContext(SSEContext);
  if (!ctx) throw new Error("useSSE must be used within SSEProvider");
  return ctx;
}
