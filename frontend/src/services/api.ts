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
  AgentMetric,
  ChatRole,
  Conversation,
  ChatMessage,
  RelatedAlert,
  CitedKnowledgeEntry,
  VoiceChatResponse,
  QuickVoiceResponse,
  DispatchTask,
  SubjectSpecsData,
  EquipmentItem,
  ScheduleEventData,
} from "@/types/railway";

export type { RelatedAlert, CitedKnowledgeEntry };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

function json(value: unknown): RequestInit {
  return {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  };
}

export async function getRecentEvents(): Promise<RailwayEvent[]> {
  return request("/api/events/recent");
}

export interface LoginResponse {
  token: string;
  user: string;
  role: string;
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  return request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

export async function logout(): Promise<void> {
  const token = localStorage.getItem("auth_token") || "";
  await fetch("/api/auth/logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getMe(): Promise<{ user: string; role: string }> {
  const token = localStorage.getItem("auth_token") || "";
  const res = await fetch("/api/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("未授权");
  return res.json();
}

export async function getInspections(): Promise<Inspection[]> {
  return request("/api/inspections");
}

export async function getInspectionScheduling(): Promise<SchedulingData> {
  return request("/api/inspections/scheduling");
}

export async function getKnowledge(): Promise<KnowledgeCollection> {
  return request("/api/knowledge");
}

export async function searchKnowledge(
  query: string,
  category?: string,
): Promise<{ source: string; items: KnowledgeItem[] }> {
  const params = new URLSearchParams({ q: query });
  if (category) params.set("category", category);
  return request(`/api/knowledge/search?${params}`);
}

export interface KnowledgeStats {
  total: number;
  total_references: number;
  covered_categories: number;
  total_categories: number;
  today_agent_refs: number;
}

export async function getKnowledgeStats(): Promise<KnowledgeStats> {
  return request("/api/knowledge/stats");
}

export interface SimilarCase {
  text: string;
  score: number;
  source: string;
  category: string;
  title?: string;
}

export async function getSimilarCases(alarmId: string): Promise<{ items: SimilarCase[] }> {
  return request(`/api/alerts/${encodeURIComponent(alarmId)}/similar-cases`);
}

export async function getKnowledgeNeighbors(
  knowledgeId: string,
  topK = 8,
): Promise<{ nodes: KnowledgeNeighbor[]; edges: { source: string; target: string; weight: number }[] }> {
  return request(`/api/knowledge/${encodeURIComponent(knowledgeId)}/neighbors?top_k=${topK}`);
}

export interface KnowledgeCitationsResponse {
  total: number;
  citations: KnowledgeCitation[];
}

export async function getKnowledgeCitations(
  knowledgeId: string,
): Promise<KnowledgeCitationsResponse> {
  return request(`/api/knowledge/${encodeURIComponent(knowledgeId)}/citations`);
}

export async function getRelatedAlerts(
  knowledgeId: string,
): Promise<{ items: RelatedAlert[] }> {
  return request(`/api/knowledge/${encodeURIComponent(knowledgeId)}/related-alerts`);
}

export async function createKnowledge(
  category: string,
  item: Partial<KnowledgeItem>,
): Promise<KnowledgeItem> {
  return request("/api/knowledge", { method: "POST", ...json({ category, item }) });
}

export async function updateKnowledge(
  knowledgeId: string,
  category: string,
  item: Partial<KnowledgeItem>,
): Promise<KnowledgeItem> {
  return request(`/api/knowledge/${encodeURIComponent(knowledgeId)}`, {
    method: "PUT",
    ...json({ category, item }),
  });
}

export async function deleteKnowledge(knowledgeId: string): Promise<void> {
  return request(`/api/knowledge/${encodeURIComponent(knowledgeId)}`, { method: "DELETE" });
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
  return request("/api/knowledge/upload", { method: "POST", body: form });
}

export async function updateAlertStatus(
  alarmId: string,
  status: AlertStatus,
): Promise<RailwayEvent> {
  return request(`/api/alerts/${encodeURIComponent(alarmId)}/status`, {
    method: "PUT",
    ...json({ status }),
  });
}

export async function getAlertDecisions(alarmId: string): Promise<AgentDecisionRecord[]> {
  return request(`/api/alerts/${encodeURIComponent(alarmId)}/decisions`);
}

export async function getCitedKnowledge(
  alarmId: string,
): Promise<{ items: CitedKnowledgeEntry[] }> {
  return request(`/api/alerts/${encodeURIComponent(alarmId)}/cited-knowledge`);
}

export async function reviewAlert(
  alarmId: string,
  action: ReviewAction,
  notes?: string,
): Promise<{ alarm_id: string; review_status: string; human_action: string; human_notes: string | null }> {
  return request(`/api/alerts/${encodeURIComponent(alarmId)}/review`, {
    method: "POST",
    ...json({ action, notes }),
  });
}

export async function getAgentStats(): Promise<AgentStats> {
  return request("/api/agent/stats");
}

export async function getAgents(): Promise<{ agents: AgentInfo[] }> {
  return request("/api/agents");
}

export async function getAgentMetrics(): Promise<{ metrics: AgentMetric[] }> {
  return request("/api/agents/metrics");
}

export async function getChatRoles(): Promise<ChatRole[]> {
  return request("/api/chat/roles");
}

export async function getConversations(role?: string): Promise<Conversation[]> {
  const params = role ? `?role=${role}` : "";
  return request(`/api/chat/conversations${params}`);
}

export async function createConversation(role: string, title?: string): Promise<Conversation> {
  return request("/api/chat/conversations", { method: "POST", ...json({ role, title }) });
}

export async function deleteConversation(id: string): Promise<void> {
  return request(`/api/chat/conversations/${id}`, { method: "DELETE" });
}

export async function getMessages(conversationId: string): Promise<ChatMessage[]> {
  return request(`/api/chat/conversations/${conversationId}/messages`);
}

export async function sendMessage(
  conversationId: string,
  content: string,
  imageBase64?: string,
): Promise<ChatMessage> {
  return request(`/api/chat/conversations/${conversationId}/messages`, {
    method: "POST",
    ...json({ content, image_base64: imageBase64 }),
  });
}

export async function exportChatSummary(conversationIds: string[]): Promise<{
  content: string;
  conversation_count: number;
  filename: string;
}> {
  return request("/api/chat/export", {
    method: "POST",
    ...json({ conversation_ids: conversationIds }),
  });
}

export async function sendVoiceChat(
  conversationId: string,
  text: string,
  role: string,
): Promise<VoiceChatResponse> {
  return request("/api/voice/chat", {
    method: "POST",
    ...json({ text, role, conversation_id: conversationId }),
  });
}

export async function sendQuickVoice(
  text: string,
  context?: { rail_section?: string | null; task_id?: string | null },
): Promise<QuickVoiceResponse> {
  const body: Record<string, unknown> = { text };
  if (context?.rail_section) body.rail_section = context.rail_section;
  if (context?.task_id) body.task_id = context.task_id;
  return request("/api/voice/quick", {
    method: "POST",
    ...json(body),
  });
}

export async function getVoiceMessageAudio(messageId: string): Promise<{ audio_base64: string | null; audio_format: string | null }> {
  return request(`/api/voice/messages/${messageId}/audio`);
}

export async function getDispatchTasks(): Promise<DispatchTask[]> {
  return request("/api/dispatch/tasks");
}

export async function getSubjectSpecs(subjectId: string): Promise<SubjectSpecsData> {
  return request(`/api/dispatch/specs/${encodeURIComponent(subjectId)}`);
}

export async function getEquipment(): Promise<EquipmentItem[]> {
  return request("/api/dispatch/equipment");
}

export async function getDispatchSchedule(): Promise<ScheduleEventData[]> {
  return request("/api/dispatch/schedule");
}

export async function createDispatchTask(payload: {
  lineType: string;
  assigneeName: string;
  roleType: string;
  mileageRange: string;
  priority?: string;
}): Promise<DispatchTask> {
  return request("/api/dispatch/tasks", { method: "POST", ...json(payload) });
}

export async function toggleEquipment(eqId: string): Promise<EquipmentItem> {
  return request(`/api/dispatch/equipment/${encodeURIComponent(eqId)}`, {
    method: "PUT",
  });
}

export async function updateScheduleItem(
  schedId: string,
  times: { start_time: string; end_time: string },
): Promise<ScheduleEventData> {
  return request(`/api/dispatch/schedule/${encodeURIComponent(schedId)}`, {
    method: "PUT",
    ...json(times),
  });
}

export async function replanSchedule(): Promise<ScheduleEventData[]> {
  return request("/api/dispatch/schedule/replan", { method: "POST" });
}

export async function applySuggestion(payload: {
  rail_section: string;
  suggested_action: string;
  priority?: string;
}): Promise<DispatchTask> {
  return request("/api/dispatch/suggestions/apply", {
    method: "POST",
    ...json(payload),
  });
}
