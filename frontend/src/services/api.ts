import type {
  RailwayEvent,
  Inspection,
  SchedulingData,
  KnowledgeCollection,
  KnowledgeItem,
  KnowledgeNeighbor,
  KnowledgeCitation,
  AlertStatus,
  ReviewAction,
  AgentDecisionRecord,
  AgentStats,
  AgentInfo,
  ChatRole,
  Conversation,
  ChatMessage,
  RelatedAlert,
  CitedKnowledgeEntry,
} from "@/types/railway";

export type { RelatedAlert, CitedKnowledgeEntry };

export async function getRecentEvents(): Promise<RailwayEvent[]> {
  const res = await fetch("/api/events/recent");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getInspections(): Promise<Inspection[]> {
  const res = await fetch("/api/inspections");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getInspectionScheduling(): Promise<SchedulingData> {
  const res = await fetch("/api/inspections/scheduling");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getKnowledge(): Promise<KnowledgeCollection> {
  const res = await fetch("/api/knowledge");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function searchKnowledge(
  query: string,
  category?: string,
): Promise<{ source: string; items: unknown[] }> {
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
  const res = await fetch(`/api/alerts/${encodeURIComponent(alarmId)}/similar-cases`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getKnowledgeNeighbors(
  knowledgeId: string,
  topK = 8,
): Promise<{ nodes: KnowledgeNeighbor[]; edges: { source: string; target: string; weight: number }[] }> {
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
  const res = await fetch(`/api/knowledge/${encodeURIComponent(knowledgeId)}/citations`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getRelatedAlerts(
  knowledgeId: string,
): Promise<{ items: RelatedAlert[] }> {
  const res = await fetch(`/api/knowledge/${encodeURIComponent(knowledgeId)}/related-alerts`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function createKnowledge(
  category: string,
  item: Partial<KnowledgeItem>,
): Promise<KnowledgeItem> {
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

export async function getAlertDecisions(alarmId: string): Promise<AgentDecisionRecord[]> {
  const res = await fetch(`/api/alerts/${encodeURIComponent(alarmId)}/decisions`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getCitedKnowledge(
  alarmId: string,
): Promise<{ items: CitedKnowledgeEntry[] }> {
  const res = await fetch(`/api/alerts/${encodeURIComponent(alarmId)}/cited-knowledge`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function reviewAlert(
  alarmId: string,
  action: ReviewAction,
  notes?: string,
): Promise<{ alarm_id: string; review_status: string; human_action: string; human_notes: string | null }> {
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
  const res = await fetch("/api/agent/stats");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getAgents(): Promise<{ agents: AgentInfo[] }> {
  const res = await fetch("/api/agents");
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
