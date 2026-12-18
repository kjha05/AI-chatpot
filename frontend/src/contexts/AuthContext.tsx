import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, applySession, tokenStore } from "@/lib/api";
import { authApi } from "@/services/auth";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionError: boolean;
  retrySession: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: { full_name: string; email: string; password: string; language?: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.access));
  const [sessionError, setSessionError] = useState(false);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      if (!tokenStore.access) {
        setLoading(false);
        return;
      }
      try {
        const me = await authApi.me();
        if (active) setUser(me);
      } catch (error) {
        // Keep the stored session on transient failures (network, 429, 5xx);
        // only discard it when the server actually rejects the credentials.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          tokenStore.clear();
        } else if (active) {
          setSessionError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void bootstrap();
    const handleExpired = () => setUser(null);
    window.addEventListener("mediguard:session-expired", handleExpired);
    return () => {
      active = false;
      window.removeEventListener("mediguard:session-expired", handleExpired);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session = await authApi.login({ email, password });
    applySession(session);
    setUser(session.user);
    return session.user;
  }, []);

  const register = useCallback(
    async (payload: { full_name: string; email: string; password: string; language?: string }) => {
      const session = await authApi.register(payload);
      applySession(session);
      setUser(session.user);
      return session.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout(tokenStore.refresh);
    } catch {
      /* the local session is cleared even if the server call fails */
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!tokenStore.access) return;
    const me = await authApi.me();
    setUser(me);
    setSessionError(false);
  }, []);

  const retrySession = useCallback(async () => {
    if (!tokenStore.access) return;
    setSessionError(false);
    setLoading(true);
    try {
      await refreshUser();
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        tokenStore.clear();
      } else {
        setSessionError(true);
      }
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, sessionError, retrySession, login, register, logout, refreshUser, setUser }),
    [user, loading, sessionError, retrySession, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
