import { apiRequest } from "@/lib/api";
import type {
  AdminHealth,
  AdminStats,
  AdminUser,
  DiseaseDetail,
  DiseaseListItem,
  ErrorLogItem,
  FeedbackItem,
  KnowledgeSource,
  Page,
} from "@/types";

export const adminApi = {
  stats() {
    return apiRequest<AdminStats>("/api/v1/admin/stats");
  },
  health() {
    return apiRequest<AdminHealth>("/api/v1/admin/health");
  },
  users(params: { q?: string; page?: number; page_size?: number } = {}) {
    const query = new URLSearchParams({ page: String(params.page ?? 1), page_size: String(params.page_size ?? 25) });
    if (params.q) query.set("q", params.q);
    return apiRequest<Page<AdminUser>>(`/api/v1/admin/users?${query.toString()}`);
  },
  updateUser(id: string, payload: { role?: "user" | "admin"; is_active?: boolean }) {
    return apiRequest<AdminUser>(`/api/v1/admin/users/${id}`, { method: "PATCH", body: payload });
  },
  diseases(params: { q?: string; status?: string; page?: number; page_size?: number } = {}) {
    const query = new URLSearchParams({ page: String(params.page ?? 1), page_size: String(params.page_size ?? 50) });
    if (params.q) query.set("q", params.q);
    if (params.status) query.set("status", params.status);
    return apiRequest<Page<DiseaseListItem>>(`/api/v1/admin/diseases?${query.toString()}`);
  },
  createDisease(payload: Record<string, unknown>) {
    return apiRequest<DiseaseDetail>("/api/v1/admin/diseases", { method: "POST", body: payload });
  },
  updateDisease(id: string, payload: Record<string, unknown>) {
    return apiRequest<DiseaseDetail>(`/api/v1/admin/diseases/${id}`, { method: "PATCH", body: payload });
  },
  reindexDisease(id: string) {
    return apiRequest<{ source_id: string; chunks_created: number }>(`/api/v1/admin/diseases/${id}/reindex`, {
      method: "POST",
    });
  },
  knowledge() {
    return apiRequest<KnowledgeSource[]>("/api/v1/admin/knowledge");
  },
  createKnowledge(payload: { title: string; publisher: string; url: string; license_note?: string; content: string }) {
    return apiRequest<{ source_id: string; chunks_created: number; embedding_model: string }>(
      "/api/v1/admin/knowledge",
      { method: "POST", body: payload },
    );
  },
  deleteKnowledge(id: string) {
    return apiRequest<void>(`/api/v1/admin/knowledge/${id}`, { method: "DELETE" });
  },
  reindexAll() {
    return apiRequest<{ chunks_created: number }>("/api/v1/admin/knowledge/reindex", { method: "POST" });
  },
  feedback(params: { status?: string; page?: number; page_size?: number } = {}) {
    const query = new URLSearchParams({ page: String(params.page ?? 1), page_size: String(params.page_size ?? 25) });
    if (params.status) query.set("status", params.status);
    return apiRequest<Page<FeedbackItem>>(`/api/v1/admin/feedback?${query.toString()}`);
  },
  resolveFeedback(id: string, adminNote: string, resolved = true) {
    return apiRequest<FeedbackItem>(`/api/v1/admin/feedback/${id}`, {
      method: "PATCH",
      body: { resolved, admin_note: adminNote },
    });
  },
  errorLogs(page = 1) {
    return apiRequest<Page<ErrorLogItem>>(`/api/v1/admin/error-logs?page=${page}&page_size=25`);
  },
  auditLogs(page = 1) {
    return apiRequest<{ total: number; page: number; page_size: number; items: Record<string, unknown>[] }>(
      `/api/v1/admin/audit-logs?page=${page}&page_size=25`,
    );
  },
};
