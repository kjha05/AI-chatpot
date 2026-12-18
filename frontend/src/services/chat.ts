import { apiRequest } from "@/lib/api";
import type { ChatResponse, ChatStatus, ConversationDetail, ConversationSummary, Language, Page } from "@/types";

export const chatApi = {
  send(payload: { message: string; conversation_id?: string; language?: Language }) {
    return apiRequest<ChatResponse>("/api/v1/chat", { method: "POST", body: payload });
  },
  status() {
    return apiRequest<ChatStatus>("/api/v1/chat/status");
  },
};

export const conversationsApi = {
  list(params: { q?: string; page?: number; page_size?: number } = {}) {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    query.set("page", String(params.page ?? 1));
    query.set("page_size", String(params.page_size ?? 50));
    return apiRequest<Page<ConversationSummary>>(`/api/v1/conversations?${query.toString()}`);
  },
  get(id: string) {
    return apiRequest<ConversationDetail>(`/api/v1/conversations/${id}`);
  },
  rename(id: string, title: string) {
    return apiRequest<ConversationSummary>(`/api/v1/conversations/${id}?title=${encodeURIComponent(title)}`, {
      method: "PATCH",
    });
  },
  remove(id: string) {
    return apiRequest<void>(`/api/v1/conversations/${id}`, { method: "DELETE" });
  },
  clearAll() {
    return apiRequest<void>("/api/v1/conversations", { method: "DELETE" });
  },
};
