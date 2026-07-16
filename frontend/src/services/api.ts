import type {
  RailwayEvent,
  Inspection,
  KnowledgeCollection,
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
  if (USE_MOCK) {
    return [
      { key: "safety_expert", name: "安全分析专家", description: "异物识别、风险评估、处置建议", icon: "Shield" },
      { key: "maintenance_eng", name: "设备维修工程师", description: "设备故障诊断、维修方案", icon: "Wrench" },
      { key: "dispatch_cmd", name: "调度指挥官", description: "全局调度、资源协调、应急响应", icon: "Radio" },
    ];
  }
  const res = await fetch("/api/chat/roles");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function getConversations(role?: string): Promise<Conversation[]> {
  if (USE_MOCK) {
    return [];
  }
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
  if (USE_MOCK) {
    return [];
  }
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
