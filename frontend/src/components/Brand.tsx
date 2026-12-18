import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
        <path
          d="M12 20s-7-4.35-7-9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7 3.5C19 15.65 12 20 12 20Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M9 12h2l1-2 1.5 4 1-2H16" stroke="#42c2b8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function Brand({ to = "/", className, compact = false }: { to?: string; className?: string; compact?: boolean }) {
  return (
    <Link to={to} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="MediGuard AI home">
      <BrandMark />
      <span className="flex flex-col leading-none">
        <span className="text-[1.05rem] font-semibold tracking-tight text-foreground">
          MediGuard <span className="text-primary">AI</span>
        </span>
        {compact ? null : (
          <span className="mt-1 text-[0.65rem] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Health information
          </span>
        )}
      </span>
    </Link>
  );
}
