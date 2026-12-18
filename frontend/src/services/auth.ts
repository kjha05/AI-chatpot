import { apiDownload, apiRequest } from "@/lib/api";
import type { AuthSession, SessionItem, User } from "@/types";

export const authApi = {
  register(payload: { full_name: string; email: string; password: string; language?: string }) {
    return apiRequest<AuthSession>("/api/v1/auth/register", {
      method: "POST",
      body: payload,
      skipAuth: true,
      retryOnUnauthorized: false,
    });
  },
  login(payload: { email: string; password: string }) {
    return apiRequest<AuthSession>("/api/v1/auth/login", {
      method: "POST",
      body: payload,
      skipAuth: true,
      retryOnUnauthorized: false,
    });
  },
  me() {
    return apiRequest<User>("/api/v1/auth/me");
  },
  logout(refreshToken: string | null, allSessions = false) {
    return apiRequest<{ message: string }>("/api/v1/auth/logout", {
      method: "POST",
      body: { refresh_token: refreshToken, all_sessions: allSessions },
      retryOnUnauthorized: false,
    });
  },
  sessions() {
    return apiRequest<SessionItem[]>("/api/v1/auth/sessions");
  },
  revokeSession(id: string) {
    return apiRequest<{ message: string }>(`/api/v1/auth/sessions/${id}`, { method: "DELETE" });
  },
  changePassword(payload: { current_password: string; new_password: string }) {
    return apiRequest<{ message: string }>("/api/v1/auth/change-password", { method: "POST", body: payload });
  },
  forgotPassword(email: string) {
    return apiRequest<{ message: string; dev_reset_token: string | null }>("/api/v1/auth/forgot-password", {
      method: "POST",
      body: { email },
      skipAuth: true,
    });
  },
  resetPassword(token: string, newPassword: string) {
    return apiRequest<{ message: string }>("/api/v1/auth/reset-password", {
      method: "POST",
      body: { token, new_password: newPassword },
      skipAuth: true,
    });
  },
  acceptDisclaimer() {
    return apiRequest<User>("/api/v1/auth/accept-disclaimer", { method: "POST" });
  },
  updateProfile(payload: Record<string, unknown>) {
    return apiRequest<User>("/api/v1/users/me/profile", { method: "PATCH", body: payload });
  },
  exportData() {
    return apiDownload("/api/v1/users/me/export", "mediguard-export.json");
  },
  deleteAccount(password: string) {
    return apiRequest<void>(`/api/v1/users/me?password=${encodeURIComponent(password)}`, { method: "DELETE" });
  },
};
