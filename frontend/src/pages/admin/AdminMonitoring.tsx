import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, ScrollText } from "lucide-react";
import { Alert, Badge, InlineError, Skeleton } from "@/components/ui/feedback";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import { adminApi } from "@/services/admin";

export default function AdminMonitoring() {
  const health = useQuery({ queryKey: ["admin-health"], queryFn: () => adminApi.health() });
  const errors = useQuery({ queryKey: ["admin-error-logs"], queryFn: () => adminApi.errorLogs(1) });
  const audit = useQuery({ queryKey: ["admin-audit-logs"], queryFn: () => adminApi.auditLogs(1) });

  return (
    <div className="space-y-4">
      {health.isError ? (
        <InlineError message="System health could not be loaded." onRetry={() => health.refetch()} />
      ) : health.isLoading ? (
        <Skeleton className="h-36 w-full" />
      ) : health.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "Overall status", value: health.data.status, tone: health.data.status === "ok" ? "success" : "warning" },
              { label: "Database", value: health.data.database, tone: health.data.database === "ok" ? "success" : "danger" },
              {
                label: "AI provider",
                value: `${health.data.ai_mode} (${health.data.ai_provider})`,
                tone: health.data.ai_mode === "live" ? "success" : health.data.ai_mode === "degraded" ? "warning" : "danger",
              },
              { label: "OCR engine", value: health.data.ocr_available ? "available" : "unavailable", tone: health.data.ocr_available ? "success" : "warning" },
              { label: "Upload storage", value: health.data.uploads_writable ? "writable" : "read-only", tone: health.data.uploads_writable ? "success" : "danger" },
              { label: "Errors in last 24h", value: String(health.data.error_logs_recent), tone: health.data.error_logs_recent > 0 ? "warning" : "success" },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="pt-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                  <p className="mt-1.5 flex items-center gap-2 text-sm font-semibold">
                    <Badge tone={item.tone as "success" | "warning" | "danger"}>{item.value}</Badge>
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Environment: {health.data.environment} · Version {health.data.version}
          </p>
          {health.data.warnings.length > 0 ? (
            <Alert tone="warning" title="Configuration warnings">
              <ul className="list-disc space-y-1 pl-4">
                {health.data.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
        </>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-warning" /> Recent error logs</CardTitle>
          </CardHeader>
          <CardContent>
            {errors.isLoading ? (
              <Skeleton className="h-40" />
            ) : errors.data && errors.data.items.length > 0 ? (
              <div className="max-h-80 space-y-2 overflow-y-auto scrollbar-thin">
                {errors.data.items.map((log) => (
                  <div key={log.id} className="rounded-md border border-border p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium">
                        {log.method} {log.path}
                      </span>
                      <Badge tone="danger">{log.status_code}</Badge>
                    </div>
                    <p className="mt-1 break-words text-muted-foreground">{log.message}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{formatDateTime(log.created_at)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                No server errors recorded. Good sign.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ScrollText className="h-4 w-4 text-primary" /> Audit trail</CardTitle>
          </CardHeader>
          <CardContent>
            {audit.isLoading ? (
              <Skeleton className="h-40" />
            ) : audit.data && audit.data.items.length > 0 ? (
              <div className="max-h-80 space-y-1.5 overflow-y-auto scrollbar-thin">
                {audit.data.items.map((entry) => (
                  <div key={String(entry.id)} className="flex items-start justify-between gap-2 rounded-md border border-border p-2.5 text-xs">
                    <div>
                      <p className="font-medium">{String(entry.action)}</p>
                      <p className="text-muted-foreground">
                        {entry.actor_email ? String(entry.actor_email) : "system"}
                        {entry.target_type ? ` · ${String(entry.target_type)}` : ""}
                      </p>
                    </div>
                    <span className="flex-none text-[11px] text-muted-foreground">{formatDateTime(String(entry.created_at))}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No audit entries yet.</p>
            )}
            <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
              <Activity className="h-3 w-3" /> Audit entries record security events only — never chat or document content.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
