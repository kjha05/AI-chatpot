import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Globe, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge, Spinner } from "@/components/ui/feedback";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import { languageOptions } from "@/i18n/translations";
import { cn, relativeTime } from "@/lib/utils";
import { notificationsApi } from "@/services/health";
import type { Language } from "@/types";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useLanguage();
  return (
    <div className="relative inline-flex items-center">
      <Globe className="pointer-events-none absolute left-2.5 h-4 w-4 text-muted-foreground" aria-hidden />
      <select
        aria-label="Language"
        value={language}
        onChange={(event) => setLanguage(event.target.value as Language)}
        className={cn(
          "h-9 appearance-none rounded-md border border-border bg-card pl-8 pr-7 text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          compact && "w-9 pl-0 pr-0 text-transparent",
        )}
      >
        {languageOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.native}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ThemeToggle() {
  const { theme, resolved, setTheme } = useTheme();
  const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Appearance: ${theme} (${resolved}). Switch to ${next}`}
      title={`Appearance: ${theme}`}
      onClick={() => setTheme(next)}
    >
      <Icon className="h-[18px] w-[18px]" />
    </Button>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationsApi.list(),
    refetchInterval: 60_000,
  });

  const markAll = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markOne = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const unread = query.data?.unread ?? 0;

  return (
    <div className="relative" ref={containerRef}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        onClick={() => setOpen((value) => !value)}
        className="relative"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 ? (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </Button>
      {open ? (
        <div className="absolute right-0 top-11 z-40 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-border bg-card shadow-elevated animate-fade-in">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending || unread === 0}
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto scrollbar-thin">
            {query.isLoading ? (
              <div className="flex justify-center p-6">
                <Spinner />
              </div>
            ) : query.data && query.data.items.length > 0 ? (
              query.data.items.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "flex gap-3 border-b border-border/70 px-4 py-3 last:border-b-0",
                    !item.read_at && "bg-primary-soft/40",
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">{item.title}</p>
                      {!item.read_at ? <Badge tone="primary">New</Badge> : null}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{item.body}</p>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span>{relativeTime(item.created_at)}</span>
                      {item.link ? (
                        <Link to={item.link} className="font-medium text-primary hover:underline" onClick={() => setOpen(false)}>
                          Open
                        </Link>
                      ) : null}
                    </div>
                  </div>
                  {!item.read_at ? (
                    <button
                      type="button"
                      onClick={() => markOne.mutate(item.id)}
                      aria-label="Mark as read"
                      className="mt-1 h-6 w-6 flex-none rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Check className="mx-auto h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications yet.</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
