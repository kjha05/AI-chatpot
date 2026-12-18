import { ArrowRight, Menu, X } from "lucide-react";
import { Suspense, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { Brand } from "@/components/Brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { RouteFallback } from "@/components/layout/guards";
import { useAuth } from "@/contexts/AuthContext";

const sections = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#safety", label: "Safety" },
  { href: "#privacy", label: "Privacy" },
];

export function PublicLayout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur">
        <div className="container flex h-16 items-center justify-between gap-4">
          <Brand />
          <nav className="hidden items-center gap-7 md:flex" aria-label="Main">
            {sections.map((section) => (
              <a key={section.href} href={section.href} className="text-sm font-medium text-muted-foreground transition hover:text-foreground">
                {section.label}
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to="/app" className={buttonVariants({ size: "sm" })}>
                Open dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  Sign in
                </Link>
                <Link to="/register" className={buttonVariants({ size: "sm" })}>
                  Get started <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen((v) => !v)} aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
        {open ? (
          <div className="border-t border-border bg-card px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {sections.map((section) => (
                <a key={section.href} href={section.href} onClick={() => setOpen(false)} className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted">
                  {section.label}
                </a>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Link to="/login" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Sign in
                </Link>
                <Link to="/register" className={buttonVariants({ size: "sm" })}>
                  Get started
                </Link>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="container grid gap-8 py-12 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <Brand />
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              MediGuard AI makes reliable health information easier to understand through careful,
              source-grounded explanations in English, Hindi and Marathi.
            </p>
            <p className="max-w-sm rounded-md border border-warning/25 bg-warning/5 p-3 text-xs leading-relaxed text-muted-foreground">
              MediGuard AI is an informational and educational platform. It does not diagnose conditions,
              prescribe medicines or replace professional medical care. In an emergency, contact your local
              emergency number.
            </p>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-semibold">Platform</p>
            <a href="#features" className="block text-muted-foreground hover:text-foreground">Features</a>
            <a href="#how-it-works" className="block text-muted-foreground hover:text-foreground">How it works</a>
            <a href="#safety" className="block text-muted-foreground hover:text-foreground">Safety approach</a>
            <Link to="/register" className="block text-muted-foreground hover:text-foreground">Create account</Link>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-semibold">Account</p>
            <Link to="/login" className="block text-muted-foreground hover:text-foreground">Sign in</Link>
            <Link to="/forgot-password" className="block text-muted-foreground hover:text-foreground">Reset password</Link>
            <a href="mailto:support@mediguard.ai" className="block text-muted-foreground hover:text-foreground">Contact support</a>
          </div>
        </div>
        <div className="border-t border-border">
          <div className="container flex flex-col gap-2 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} MediGuard AI. All rights reserved.</p>
            <p>Health information sourced from WHO, CDC, NHS and national health programmes.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
