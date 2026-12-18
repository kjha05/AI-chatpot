import {
  BookOpen,
  ChevronDown,
  FileText,
  FolderHeart,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings as SettingsIcon,
  Shield,
  Stethoscope,
  X,
} from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AiModeBanner } from "@/components/AiModeBanner";
import { Brand } from "@/components/Brand";
import { DisclaimerGate } from "@/components/layout/DisclaimerGate";
import { RouteFallback } from "@/components/layout/guards";
import { LanguageSwitcher, NotificationBell, ThemeToggle } from "@/components/layout/AppControls";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { TranslationKey } from "@/i18n/translations";
import { cn, initials } from "@/lib/utils";

interface NavItem {
  to: string;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const primaryNav: NavItem[] = [
  { to: "/app", labelKey: "nav.dashboard", icon: LayoutDashboard, end: true },
  { to: "/app/chat", labelKey: "nav.chat", icon: MessageSquare },
  { to: "/app/symptoms", labelKey: "nav.symptoms", icon: Stethoscope },
  { to: "/app/diseases", labelKey: "nav.diseases", icon: BookOpen },
];

const informationNav: NavItem[] = [
  { to: "/app/documents", labelKey: "nav.documents", icon: FileText },
  { to: "/app/health-records", labelKey: "nav.records", icon: FolderHeart },
];

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const { t } = useLanguage();
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary-soft text-primary"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn("h-[18px] w-[18px]", isActive ? "text-primary" : "text-muted-foreground")} />
          <span>{t(item.labelKey)}</span>
        </>
      )}
    </NavLink>
  );
}

function NavSection({ title, items, onNavigate }: { title: string; items: NavItem[]; onNavigate?: () => void }) {
  return (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">{title}</p>
      {items.map((item) => (
        <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
      ))}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  if (!user) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-2.5 text-sm shadow-sm transition hover:bg-muted"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-[11px] font-semibold text-white">
          {initials(user.full_name)}
        </span>
        <span className="hidden max-w-28 truncate font-medium sm:block">{user.full_name.split(" ")[0]}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-11 z-40 w-60 overflow-hidden rounded-lg border border-border bg-card shadow-elevated animate-fade-in">
          <div className="border-b border-border px-4 py-3">
            <p className="truncate text-sm font-semibold">{user.full_name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <div className="p-1.5">
            <Link
              to="/app/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-muted"
            >
              <SettingsIcon className="h-4 w-4 text-muted-foreground" /> Settings
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setOpen(false);
                await logout();
                navigate("/");
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted"
            >
              <LogOut className="h-4 w-4 text-muted-foreground" /> Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const sidebar = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col gap-6 p-4">
      <Brand to="/app" />
      <nav className="flex-1 space-y-5 overflow-y-auto scrollbar-thin">
        <NavSection title={t("nav.workspace")} items={primaryNav} onNavigate={onNavigate} />
        <NavSection title={t("nav.information")} items={informationNav} onNavigate={onNavigate} />
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
            {t("nav.account")}
          </p>
          <SidebarLink item={{ to: "/app/settings", labelKey: "nav.settings", icon: SettingsIcon }} onNavigate={onNavigate} />
          {user?.role === "admin" ? (
            <SidebarLink item={{ to: "/app/admin", labelKey: "nav.admin", icon: Shield }} onNavigate={onNavigate} />
          ) : null}
        </div>
      </nav>
      <div className="rounded-md border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
        MediGuard AI provides general health information for education. It is not a diagnosis or a
        substitute for professional care.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-card lg:block">
        {sidebar()}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-border bg-card shadow-elevated">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar(() => setMobileOpen(false))}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <div className="lg:hidden">
                <Brand to="/app" compact />
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="hidden sm:block">
                <LanguageSwitcher />
              </div>
              <ThemeToggle />
              <NotificationBell />
              <UserMenu />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:py-8">
          <AiModeBanner />
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </main>
        <footer className="mx-auto w-full max-w-7xl px-4 pb-8 text-xs text-muted-foreground sm:px-6">
          <div className="flex flex-col gap-1 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} MediGuard AI — informational health platform.</p>
            <p>Emergency? Call your local emergency number immediately.</p>
          </div>
        </footer>
      </div>
      <DisclaimerGate />
    </div>
  );
}
