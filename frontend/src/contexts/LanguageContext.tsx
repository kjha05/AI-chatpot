import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { translations, type TranslationKey } from "@/i18n/translations";
import { authApi } from "@/services/auth";
import type { Language } from "@/types";

const STORAGE_KEY = "mediguard.language";

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function readStoredLanguage(): Language {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === "en" || value === "hi" || value === "mr") return value;
  } catch {
    /* ignore */
  }
  return "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { user, setUser } = useAuth();
  const [language, setLanguageState] = useState<Language>(readStoredLanguage);

  useEffect(() => {
    if (user?.profile?.language && user.profile.language !== language) {
      setLanguageState(user.profile.language);
    }
    // Only react to the signed-in user's saved preference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.profile?.language]);

  const setLanguage = useCallback(
    (next: Language) => {
      setLanguageState(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      if (user) {
        void authApi
          .updateProfile({ language: next })
          .then((updated) => setUser(updated))
          .catch(() => undefined);
      }
    },
    [user, setUser],
  );

  const t = useCallback(
    (key: TranslationKey, fallback?: string) => {
      const entry = translations[language][key] ?? translations.en[key];
      return entry ?? fallback ?? key;
    },
    [language],
  );

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}
