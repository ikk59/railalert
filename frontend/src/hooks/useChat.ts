import { useState, useEffect, useCallback, useRef } from "react";
import type { Conversation, ChatMessage, ChatRole } from "@/types/railway";
import {
  getChatRoles,
  getConversations,
  createConversation,
  deleteConversation,
  getMessages,
  sendMessage as apiSendMessage,
} from "@/services/api";

export function useChat() {
  const [roles, setRoles] = useState<ChatRole[]>([]);
  const [activeRole, setActiveRole] = useState<string>(() => {
    return localStorage.getItem("chat_active_role") || "safety_expert";
  });
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadVersion = useRef(0);
  const convVersion = useRef(0);

  useEffect(() => {
    getChatRoles().then(setRoles).catch(() => {});
  }, []);

  useEffect(() => {
    const myVersion = ++loadVersion.current;
    let cancelled = false;

    getConversations().then((convs) => {
      if (cancelled || loadVersion.current !== myVersion) return;
      setConversations(convs);
    }).catch(() => {
      if (!cancelled && loadVersion.current === myVersion) setConversations([]);
    });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!activeConvId) return;

    const myVersion = ++convVersion.current;
    let cancelled = false;

    getMessages(activeConvId).then((msgs) => {
      if (!cancelled && convVersion.current === myVersion) setMessages(msgs);
    }).catch(() => {
      if (!cancelled && convVersion.current === myVersion) setMessages([]);
    });

    return () => { cancelled = true; };
  }, [activeConvId]);

  const handleSelectRole = useCallback((roleKey: string) => {
    setActiveRole(roleKey);
    localStorage.setItem("chat_active_role", roleKey);
  }, []);

  const handleSelectConversation = useCallback((convId: string) => {
    if (convId === activeConvId) return;
    const conv = conversations.find((c) => c.id === convId);
    if (conv) {
      setActiveRole(conv.role);
      localStorage.setItem("chat_active_role", conv.role);
    }
    setActiveConvId(convId);
  }, [activeConvId, conversations]);

  const handleNewConversation = useCallback(async () => {
    try {
      const conv = await createConversation(activeRole);
      setConversations((prev) => [conv, ...prev]);
      setActiveConvId(conv.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [activeRole]);

  const handleDeleteConversation = useCallback(async (convId: string) => {
    try {
      await deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [activeConvId]);

  const handleSendMessage = useCallback(
    async (content: string, imageBase64?: string) => {
      let convId = activeConvId;

      if (!convId) {
        try {
          const conv = await createConversation(activeRole);
          setConversations((prev) => [conv, ...prev]);
          setActiveConvId(conv.id);
          convId = conv.id;
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
          return;
        }
      }

      const optimisticUser: ChatMessage = {
        id: `temp-${Date.now()}`,
        conversation_id: convId!,
        role: "user",
        content,
        image_url: imageBase64 || null,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);
      setIsLoading(true);
      setError(null);

      try {
        const result = await apiSendMessage(convId!, content, imageBase64);
        setMessages((prev) => {
          const filtered = prev.filter((m) => !m.id.startsWith("temp-"));
          return [...filtered, optimisticUser, result];
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId ? { ...c, updated_at: new Date().toISOString() } : c,
          ),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setMessages((prev) => prev.filter((m) => !m.id.startsWith("temp-")));
      } finally {
        setIsLoading(false);
      }
    },
    [activeConvId, activeRole],
  );

  const refreshConversations = useCallback(async () => {
    try {
      const convs = await getConversations();
      setConversations(convs);
    } catch {
      // keep existing list
    }
  }, []);

  return {
    roles,
    activeRole,
    conversations,
    activeConvId,
    activeConversation: conversations.find((c) => c.id === activeConvId) ?? null,
    messages,
    isLoading,
    error,
    selectRole: handleSelectRole,
    selectConversation: handleSelectConversation,
    newConversation: handleNewConversation,
    deleteConversation: handleDeleteConversation,
    sendMessage: handleSendMessage,
    refreshConversations,
    clearError: () => setError(null),
  };
}
