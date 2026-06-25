import type { RailwayEvent } from "@/types/railway";
import mockEvents from "@/mocks/static/events.json";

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
