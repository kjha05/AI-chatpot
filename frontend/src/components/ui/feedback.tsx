import { AlertTriangle, CheckCircle2, Info, Loader2, ShieldAlert } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "default" | "primary" | "success" | "warning" | "danger" | "muted" | "outline";

const badgeTones: Record<BadgeTone, string> = {
  default: "bg-secondary text-secondary-foreground",
  primary: "bg-primary-soft text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
  outline: "border border-border text-muted-foreground",
};

export function Badge({
  tone = "default",
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

type AlertTone = "info" | "success" | "warning" | "danger";

const alertConfig: Record<AlertTone, { icon: typeof Info; classes: string; iconClasses: string }> = {
  info: { icon: Info, classes: "border-primary/25 bg-primary-soft/70 text-foreground", iconClasses: "text-primary" },
  success: { icon: CheckCircle2, classes: "border-success/25 bg-success/5 text-foreground", iconClasses: "text-success" },
  warning: { icon: AlertTriangle, classes: "border-warning/30 bg-warning/5 text-foreground", iconClasses: "text-warning" },
  danger: { icon: ShieldAlert, classes: "border-destructive/30 bg-destructive/5 text-foreground", iconClasses: "text-destructive" },
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
  action,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const { icon: Icon, classes, iconClasses } = alertConfig[tone];
  return (
    <div role="alert" className={cn("flex gap-3 rounded-md border p-4 text-sm", classes, className)}>
      <Icon className={cn("mt-0.5 h-5 w-5 flex-none", iconClasses)} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-[0.9rem] leading-relaxed text-foreground/90">{children}</div> : null}
        {action}
      </div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-primary", className)} aria-label="Loading" />;
}

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse-soft rounded-md bg-muted", className)} {...props} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-card/60 px-6 py-12 text-center", className)}>
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      <div className="space-y-1">
        <p className="font-medium text-foreground">{title}</p>
        {description ? <p className="mx-auto max-w-md text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function InlineError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm">
      <p className="font-medium text-destructive">Something went wrong</p>
      <p className="text-muted-foreground">{message}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="text-xs font-semibold text-primary underline underline-offset-2">
          Try again
        </button>
      ) : null}
    </div>
  );
}
