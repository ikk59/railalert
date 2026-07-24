import type {
  RailwayEvent,
  Inspection,
  SchedulingData,
  KnowledgeCollection,
  KnowledgeItem,
  AlertStatus,
  ReviewAction,
  ReviewStatus,
  AgentDecisionRecord,
  AgentStats,
  ChatRole,
  Conversation,
  ChatMessage,
} from "@/types/railway";
import mockEvents from "@/mocks/static/events.json";
import mockInspections from "@/mocks/static/inspections.json";
import mockKnowledge from "@/mocks/static/knowledge.json";
import mockAgentStats from "@/mocks/static/agent-stats.json";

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

export async function getInspectionScheduling(): Promise<SchedulingData> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch("/api/inspections/scheduling");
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

export async function searchKnowledge(
  query: string,
  category?: string,
): Promise<{ source: string; items: unknown[] }> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const params = new URLSearchParams({ q: query });
  if (category) params.set("category", category);
  const res = await fetch(`/api/knowledge/search?${params}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export interface KnowledgeStats {
  total: number;
  total_references: number;
  covered_categories: number;
  total_categories: number;
  today_agent_refs: number;
}

export async function getKnowledgeStats(): Promise<KnowledgeStats> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch("/api/knowledge/stats");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export interface SimilarCase {
  text: string;
  score: number;
  source: string;
  category: string;
  title?: string;
}

export async function getSimilarCases(alarmId: string): Promise<{ items: SimilarCase[] }> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch(`/api/alerts/${encodeURIComponent(alarmId)}/similar-cases`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export interface GraphNode {
  id: string;
  title: string;
  category: string;
  refs: number;
  tags: string[];
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
}

export async function getKnowledgeGraph(): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch("/api/knowledge/graph");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export interface KnowledgeNeighbor {
  id: string;
  title: string;
  category: string;
  refs: number;
  weight: number;
}

export interface KnowledgeCitation {
  knowledge_id: string;
  source_type: string;
  source_id: string;
  alarm_id: string | null;
  action?: string;
  confidence?: number;
  decision_source?: string;
  created_at: string;
}

export async function getKnowledgeNeighbors(
  knowledgeId: string,
  topK = 8,
): Promise<{ nodes: KnowledgeNeighbor[]; edges: { source: string; target: string; weight: number }[] }> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch(`/api/knowledge/${encodeURIComponent(knowledgeId)}/neighbors?top_k=${topK}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export interface KnowledgeCitationsResponse {
  total: number;
  citations: KnowledgeCitation[];
}

export async function getKnowledgeCitations(
  knowledgeId: string,
): Promise<KnowledgeCitationsResponse> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch(`/api/knowledge/${encodeURIComponent(knowledgeId)}/citations`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function createKnowledge(
  category: string,
  item: Partial<KnowledgeItem>,
): Promise<KnowledgeItem> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch("/api/knowledge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category, item }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function updateKnowledge(
  knowledgeId: string,
  category: string,
  item: Partial<KnowledgeItem>,
): Promise<KnowledgeItem> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch(`/api/knowledge/${encodeURIComponent(knowledgeId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category, item }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function deleteKnowledge(knowledgeId: string): Promise<void> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch(`/api/knowledge/${encodeURIComponent(knowledgeId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
}

export async function uploadKnowledgeDocument(
  file: File,
  category: string,
  title?: string,
): Promise<KnowledgeItem> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const form = new FormData();
  form.append("file", file);
  form.append("category", category);
  if (title) form.append("title", title);
  const res = await fetch("/api/knowledge/upload", {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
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

export async function getAlerts(status?: ReviewStatus): Promise<RailwayEvent[]> {
  if (USE_MOCK) {
    const events = mockEvents as RailwayEvent[];
    if (status) {
      return events.filter((e) => e.review_status === status);
    }
    return events;
  }
  const params = status ? `?status=${status}` : "";
  const res = await fetch(`/api/alerts${params}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getAlertDecisions(alarmId: string): Promise<AgentDecisionRecord[]> {
  if (USE_MOCK) {
    return [
      {
        id: "mock-decision-1",
        alarm_id: alarmId,
        source: "ai",
        action: "confirm",
        confidence: 0.85,
        reasoning: "石块异物30cm位于轨道中心，24h内同设备第3次告警，建议确认",
        human_action: null,
        human_notes: null,
        created_at: new Date().toISOString(),
      },
    ];
  }
  const res = await fetch(`/api/alerts/${encodeURIComponent(alarmId)}/decisions`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function reviewAlert(
  alarmId: string,
  action: ReviewAction,
  notes?: string,
): Promise<{ alarm_id: string; review_status: string; human_action: string; human_notes: string | null }> {
  if (USE_MOCK) {
    throw new Error("MOCK_MODE_NO_BACKEND");
  }
  const res = await fetch(`/api/alerts/${encodeURIComponent(alarmId)}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, notes }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function getAgentStats(): Promise<AgentStats> {
  if (USE_MOCK) {
    return mockAgentStats as AgentStats;
  }
  const res = await fetch("/api/agent/stats");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getChatRoles(): Promise<ChatRole[]> {
  const res = await fetch("/api/chat/roles");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getConversations(role?: string): Promise<Conversation[]> {
  const params = role ? `?role=${role}` : "";
  const res = await fetch(`/api/chat/conversations${params}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function createConversation(role: string, title?: string): Promise<Conversation> {
  const res = await fetch("/api/chat/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, title }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function deleteConversation(id: string): Promise<void> {
  const res = await fetch(`/api/chat/conversations/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export async function getMessages(conversationId: string): Promise<ChatMessage[]> {
  const res = await fetch(`/api/chat/conversations/${conversationId}/messages`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function sendMessage(
  conversationId: string,
  content: string,
  imageBase64?: string,
): Promise<ChatMessage> {
  const res = await fetch(`/api/chat/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, image_base64: imageBase64 }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function exportChatSummary(conversationIds: string[]): Promise<{
  content: string;
  conversation_count: number;
  filename: string;
}> {
  const res = await fetch("/api/chat/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversation_ids: conversationIds }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}
