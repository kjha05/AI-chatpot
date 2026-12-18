import { apiDownload, apiRequest } from "@/lib/api";
import type {
  CategoryCount,
  DiseaseDetail,
  DiseaseListItem,
  HealthRecord,
  Language,
  MedicalDocument,
  MedicalDocumentDetail,
  NotificationList,
  Page,
  SymptomCheckResponse,
  SymptomDetail,
  SymptomSummary,
} from "@/types";

export const diseasesApi = {
  list(params: { q?: string; category?: string; page?: number; page_size?: number } = {}) {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.category) query.set("category", params.category);
    query.set("page", String(params.page ?? 1));
    query.set("page_size", String(params.page_size ?? 50));
    return apiRequest<Page<DiseaseListItem>>(`/api/v1/diseases?${query.toString()}`);
  },
  categories() {
    return apiRequest<CategoryCount[]>("/api/v1/diseases/categories");
  },
  detail(slug: string) {
    return apiRequest<DiseaseDetail>(`/api/v1/diseases/${slug}`);
  },
};

export const symptomsApi = {
  list(params: { q?: string; category?: string } = {}) {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.category) query.set("category", params.category);
    return apiRequest<SymptomSummary[]>(`/api/v1/symptoms?${query.toString()}`);
  },
  categories() {
    return apiRequest<string[]>("/api/v1/symptoms/categories");
  },
  detail(slug: string) {
    return apiRequest<SymptomDetail>(`/api/v1/symptoms/${slug}`);
  },
  check(payload: {
    symptom_slugs: string[];
    free_text?: string;
    duration: string;
    severity: string;
    age_group?: string;
    has_fever?: boolean | null;
    additional_context?: string;
    language?: Language;
  }) {
    return apiRequest<SymptomCheckResponse>("/api/v1/symptoms/check", { method: "POST", body: payload });
  },
};

export const documentsApi = {
  list(params: { q?: string; status?: string; page?: number; page_size?: number } = {}) {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.status) query.set("status", params.status);
    query.set("page", String(params.page ?? 1));
    query.set("page_size", String(params.page_size ?? 50));
    return apiRequest<Page<MedicalDocument>>(`/api/v1/documents?${query.toString()}`);
  },
  upload(file: File, title: string, aiConsent: boolean) {
    const form = new FormData();
    form.append("file", file);
    if (title) form.append("title", title);
    form.append("ai_consent", String(aiConsent));
    return apiRequest<MedicalDocumentDetail>("/api/v1/documents", { method: "POST", formData: form });
  },
  detail(id: string) {
    return apiRequest<MedicalDocumentDetail>(`/api/v1/documents/${id}`);
  },
  rename(id: string, title: string) {
    return apiRequest<MedicalDocumentDetail>(`/api/v1/documents/${id}`, { method: "PATCH", body: { title } });
  },
  remove(id: string) {
    return apiRequest<void>(`/api/v1/documents/${id}`, { method: "DELETE" });
  },
  download(document: MedicalDocument) {
    return apiDownload(`/api/v1/documents/${document.id}/file`, document.original_filename);
  },
  confirmValues(
    id: string,
    values: { test_name: string; raw_value: string; unit?: string | null; reference_range?: string | null }[],
  ) {
    return apiRequest<MedicalDocumentDetail>(`/api/v1/documents/${id}/confirm-values`, {
      method: "POST",
      body: { confirmed: true, values },
    });
  },
  explainTerm(term: string) {
    return apiRequest<{ term: string; explanation: string; mode: string; notice: string | null }>(
      "/api/v1/documents/explain-term",
      { method: "POST", body: { term } },
    );
  },
  ocrStatus() {
    return apiRequest<{ ocr_enabled: boolean; ocr_available: boolean; message: string | null; max_upload_mb: number }>(
      "/api/v1/documents/ocr-status",
    );
  },
};

export const recordsApi = {
  list(params: { q?: string; category?: string; page?: number; page_size?: number } = {}) {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.category) query.set("category", params.category);
    query.set("page", String(params.page ?? 1));
    query.set("page_size", String(params.page_size ?? 50));
    return apiRequest<Page<HealthRecord>>(`/api/v1/health-records?${query.toString()}`);
  },
  create(payload: {
    title: string;
    category: string;
    notes?: string | null;
    recorded_on?: string | null;
    document_id?: string | null;
    tags?: string[];
  }) {
    return apiRequest<HealthRecord>("/api/v1/health-records", { method: "POST", body: payload });
  },
  update(id: string, payload: Record<string, unknown>) {
    return apiRequest<HealthRecord>(`/api/v1/health-records/${id}`, { method: "PATCH", body: payload });
  },
  remove(id: string) {
    return apiRequest<void>(`/api/v1/health-records/${id}`, { method: "DELETE" });
  },
};

export const notificationsApi = {
  list(unreadOnly = false) {
    return apiRequest<NotificationList>(`/api/v1/notifications?unread_only=${unreadOnly}&limit=40`);
  },
  markRead(id: string) {
    return apiRequest(`/api/v1/notifications/${id}/read`, { method: "POST" });
  },
  markAllRead() {
    return apiRequest<{ message: string }>("/api/v1/notifications/read-all", { method: "POST" });
  },
  remove(id: string) {
    return apiRequest<void>(`/api/v1/notifications/${id}`, { method: "DELETE" });
  },
};

export const feedbackApi = {
  submit(payload: { category: string; message: string; rating?: number | null }) {
    return apiRequest("/api/v1/feedback", { method: "POST", body: payload });
  },
  mine() {
    return apiRequest<
      { id: string; category: string; message: string; status: string; created_at: string; admin_note: string | null }[]
    >("/api/v1/feedback/me");
  },
};
