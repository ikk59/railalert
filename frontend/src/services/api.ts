import type { RailwayEvent, Inspection, KnowledgeCollection, AlertStatus } from "@/types/railway";
import mockEvents from "@/mocks/static/events.json";
import mockInspections from "@/mocks/static/inspections.json";
import mockKnowledge from "@/mocks/static/knowledge.json";

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";

export async function getRecentEvents(): Promise<RailwayEvent[]> {
  if (USE_MOCK) {
    return mockEvents as RailwayEvent[];
  }
  const res = await fetch("/api/events/recent");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getLatestMessage(): Promise<RailwayEvent | null> {
  if (USE_MOCK) {
    return (mockEvents as RailwayEvent[])[0] ?? null;
  }
  const res = await fetch("/latest");
  if (!res.ok) return null;
  const data = await res.json();
  if (data.message) return null;
  return data;
}

export async function getHistory(): Promise<RailwayEvent[]> {
  if (USE_MOCK) {
    return mockEvents as RailwayEvent[];
  }
  const res = await fetch("/history");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getInspections(): Promise<Inspection[]> {
  if (USE_MOCK) {
    return mockInspections as Inspection[];
  }
  const res = await fetch("/api/inspections");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getKnowledge(): Promise<KnowledgeCollection> {
  if (USE_MOCK) {
    return mockKnowledge as KnowledgeCollection;
  }
  const res = await fetch("/api/knowledge");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function updateAlertStatus(
  alarmId: string,
  status: AlertStatus,
): Promise<RailwayEvent> {
  if (USE_MOCK) {
    // Mock mode: no backend persistence. The caller updates local state.
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch(`/api/alerts/${encodeURIComponent(alarmId)}/status`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}


export async function aiAnalyze(
  eventData: RailwayEvent,
  userMessage?: string,
): Promise<string> {
  const res = await fetch("/api/ai-analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventData, userMessage }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.result;
}
