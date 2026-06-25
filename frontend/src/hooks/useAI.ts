import { useState, useCallback } from "react";
import type { RailwayEvent } from "@/types/railway";
import { aiAnalyze } from "@/services/api";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

interface UseAIReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  sendMessage: (message: string) => Promise<void>;
  quickAnalyze: () => Promise<void>;
  clearMessages: () => void;
}

const DEFAULT_PROMPT = "请帮我评估当前的告警详情，并预测后续可能发生的影响，给出排障建议。";

export function useAI(latestEvent: RailwayEvent | null): UseAIReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const callAPI = useCallback(
    async (userMessage: string) => {
      if (!latestEvent) {
        setError("暂无事件数据");
        return;
      }

      const userMsg: ChatMessage = { role: "user", content: userMessage, timestamp: Date.now() };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);
      setError(null);

      try {
        const result = await aiAnalyze(latestEvent, userMessage);
        const aiMsg: ChatMessage = { role: "assistant", content: result, timestamp: Date.now() };
        setMessages((prev) => [...prev, aiMsg]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "AI 分析请求失败");
      } finally {
        setIsLoading(false);
      }
    },
    [latestEvent],
  );

  const sendMessage = useCallback(
    async (message: string) => {
      if (!message.trim() || isLoading) return;
      await callAPI(message.trim());
    },
    [callAPI, isLoading],
  );

  const quickAnalyze = useCallback(async () => {
    if (isLoading) return;
    await callAPI(DEFAULT_PROMPT);
  }, [callAPI, isLoading]);

  const clearMessages = useCallback(() => {
    setMessages([]);
    setError(null);
  }, []);

  return { messages, isLoading, error, sendMessage, quickAnalyze, clearMessages };
}
