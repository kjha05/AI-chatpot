export type Language = "en" | "hi" | "mr";
export type Theme = "light" | "dark" | "system";
export type SafetyLevel = "none" | "info" | "caution" | "urgent" | "emergency";
export type AiMode = "live" | "degraded" | "unavailable";

export interface Profile {
  display_name: string | null;
  language: Language;
  theme: Theme;
  region: string;
  chat_history_enabled: boolean;
  document_ai_consent: boolean;
  health_disclaimer_acknowledged: boolean;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: "user" | "admin";
  is_active: boolean;
  email_verified: boolean;
  created_at: string;
  last_login_at: string | null;
  profile: Profile | null;
}

export interface AuthSession {
  user: User;
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface SourceRef {
  title: string;
  publisher: string;
  url: string;
  snippet?: string | null;
}

export interface SafetyNotice {
  level: SafetyLevel;
  title: string;
  message: string;
  red_flags: string[];
  emergency_numbers: Record<string, string> | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources: SourceRef[];
  safety_level: SafetyLevel;
  provider: string | null;
  model: string | null;
  grounded: boolean;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  language: Language;
  created_at: string;
  updated_at: string;
  message_count: number;
  last_message_preview: string | null;
}

export interface ConversationDetail extends ConversationSummary {
  messages: ChatMessage[];
}

export interface ChatResponse {
  conversation_id: string;
  conversation_title: string;
  user_message: ChatMessage;
  assistant_message: ChatMessage;
  safety: SafetyNotice;
  ai_mode: AiMode;
  notice: string | null;
}

export interface ChatStatus {
  mode: AiMode;
  configured: boolean;
  model: string;
  provider: string | null;
  retrieval: string;
  rag_top_k: number;
  disclaimer: string;
}

export interface DiseaseListItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  summary: string;
  status: string;
  last_reviewed_at: string | null;
}

export interface DiseaseReference {
  id: string;
  title: string;
  publisher: string;
  url: string;
}

export interface DiseaseDetail extends DiseaseListItem {
  overview: string;
  symptoms: string[];
  risk_factors: string[];
  prevention: string[];
  treatment_info: string;
  when_to_seek_care: string[];
  reviewed_by: string | null;
  references: DiseaseReference[];
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface SymptomSummary {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  is_red_flag: boolean;
}

export interface SymptomDetail extends SymptomSummary {
  common_causes: string[];
  self_care: string[];
  urgent_signs: string[];
}

export interface SymptomCheckResponse {
  urgency: {
    level: "emergency" | "urgent" | "routine";
    headline: string;
    explanation: string;
    next_steps: string[];
    emergency_numbers: Record<string, string> | null;
  };
  matched_symptoms: SymptomDetail[];
  red_flags: string[];
  general_information: string[];
  possible_categories: string[];
  self_care: string[];
  when_to_seek_care: string[];
  disclaimer: string;
}

export type DocumentStatus = "pending" | "processing" | "ready" | "failed";

export interface LabValue {
  id: string;
  test_name: string;
  raw_value: string;
  numeric_value: number | null;
  unit: string | null;
  reference_range: string | null;
  flag: "normal" | "high" | "low" | "unknown";
  confirmed: boolean;
}

export interface MedicalDocument {
  id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  status: DocumentStatus;
  ocr_used: boolean;
  page_count: number | null;
  ai_processing_consented: boolean;
  processing_error: string | null;
  created_at: string;
  updated_at: string;
  lab_value_count: number;
}

export interface MedicalDocumentDetail extends MedicalDocument {
  extracted_text: string | null;
  lab_values: LabValue[];
}

export interface HealthRecord {
  id: string;
  title: string;
  category: string;
  notes: string | null;
  recorded_on: string | null;
  document_id: string | null;
  document_title: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface NotificationList {
  items: AppNotification[];
  unread: number;
}

export interface AdminStats {
  users_total: number;
  users_active_7d: number;
  admins: number;
  conversations_total: number;
  messages_total: number;
  messages_7d: number;
  documents_total: number;
  documents_failed: number;
  diseases_published: number;
  diseases_in_review: number;
  knowledge_sources: number;
  knowledge_chunks: number;
  feedback_open: number;
  safety_events_7d: number;
  ai_mode: AiMode;
  ai_model: string;
  ai_configured: boolean;
  usage_by_day: { date: string; messages: number }[];
}

export interface AdminHealth {
  status: string;
  database: string;
  ai_provider: string;
  ai_mode: AiMode;
  ocr_available: boolean;
  uploads_writable: boolean;
  environment: string;
  version: string;
  warnings: string[];
  error_logs_recent: number;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: "user" | "admin";
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
  conversation_count: number;
  document_count: number;
}

export interface KnowledgeSource {
  id: string;
  title: string;
  publisher: string;
  url: string;
  status: string;
  license_note: string | null;
  created_at: string;
  chunk_count: number;
}

export interface FeedbackItem {
  id: string;
  category: string;
  message: string;
  rating: number | null;
  status: string;
  admin_note: string | null;
  created_at: string;
  resolved_at: string | null;
  user_email?: string | null;
}

export interface ErrorLogItem {
  id: string;
  path: string;
  method: string;
  status_code: number;
  message: string;
  created_at: string;
}

export interface SessionItem {
  id: string;
  created_at: string;
  expires_at: string;
  user_agent: string | null;
  ip_address: string | null;
  current: boolean;
}
