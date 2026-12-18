import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Database,
  FileText,
  MessageSquare,
  ShieldAlert,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Alert, InlineError, Skeleton } from "@/components/ui/feedback";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { adminApi } from "@/services/admin";

export default function AdminOverview() {
  const stats = useQuery({ queryKey: ["admin-stats"], queryFn: () => adminApi.stats() });
  const health = useQuery({ queryKey: ["admin-health"], queryFn: () => adminApi.health() });

  if (stats.isError) return <InlineError message="Statistics could not be loaded." onRetry={() => stats.refetch()} />;

  const data = stats.data;

  const kpis = [
    { label: "Total users", value: data?.users_total, icon: Users, hint: `${data?.users_active_7d ?? 0} active in 7 days` },
    { label: "Conversations", value: data?.conversations_total, icon: MessageSquare, hint: `${data?.messages_7d ?? 0} messages this week` },
    { label: "Documents", value: data?.documents_total, icon: FileText, hint: `${data?.documents_failed ?? 0} failed processing` },
    { label: "Published diseases", value: data?.diseases_published, icon: BookOpen, hint: `${data?.diseases_in_review ?? 0} awaiting review` },
  ];

  return (
    <div className="space-y-4">
      {health.data ? (
        <Alert tone={health.data.status === "ok" ? "success" : "warning"} title={`System status: ${health.data.status}`}>
          Database {health.data.database} · AI {health.data.ai_mode} ({health.data.ai_provider}) · OCR{" "}
          {health.data.ocr_available ? "available" : "unavailable"} · Uploads{" "}
          {health.data.uploads_writable ? "writable" : "read-only"} · Environment {health.data.environment}
          {health.data.warnings.length > 0 ? (
            <span className="mt-1 block text-xs">Warnings: {health.data.warnings.join(" · ")}</span>
          ) : null}
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="pt-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{kpi.label}</p>
                  {kpi.value === undefined ? <Skeleton className="mt-2 h-7 w-14" /> : <p className="mt-1 text-2xl font-semibold tabular-nums">{kpi.value}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{kpi.hint}</p>
                </div>
                <kpi.icon className="h-5 w-5 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4 text-primary" /> Message activity (7 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.isLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.usage_by_day ?? []} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="messages" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(value: string) => value.slice(5)}
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      labelFormatter={(label) => `Date: ${label}`}
                    />
                    <Area type="monotone" dataKey="messages" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#messages)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-warning" /> Safety and feedback</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Urgent or emergency answers (7d)</span>
                <Badge tone={data && data.safety_events_7d > 0 ? "warning" : "success"}>{data?.safety_events_7d ?? 0}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Open feedback</span>
                <Link to="/app/admin/feedback" className="font-medium text-primary hover:underline">{data?.feedback_open ?? 0}</Link>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Failed document jobs</span>
                <span className="font-medium">{data?.documents_failed ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Recent error logs (24h)</span>
                <Link to="/app/admin/monitoring" className="font-medium text-primary hover:underline">{health.data?.error_logs_recent ?? 0}</Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Database className="h-4 w-4 text-primary" /> Knowledge base</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Approved sources</span>
                <span className="font-medium tabular-nums">{data?.knowledge_sources ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Indexed chunks</span>
                <span className="font-medium tabular-nums">{data?.knowledge_chunks ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">AI provider</span>
                <Badge tone={data?.ai_mode === "live" ? "success" : data?.ai_mode === "degraded" ? "warning" : "danger"}>
                  {data?.ai_mode ?? "—"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">Model: {data?.ai_model}</p>
              <Link to="/app/admin/knowledge" className="inline-block text-xs font-medium text-primary hover:underline">
                Manage knowledge sources
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      {data && data.ai_mode !== "live" ? (
        <Alert tone="warning" title="The assistant is not using a live AI model">
          {data.ai_configured
            ? "A Gemini key is configured but the provider is not currently live. Check the monitoring page and server logs."
            : "No GEMINI_API_KEY is configured. Assistant answers are clearly-labelled offline development summaries, not generated answers."}
        </Alert>
      ) : null}

      {data && data.documents_failed > 0 ? (
        <Alert tone="info" title="Some documents could not be read">
          <span className="flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5" /> Failed jobs are usually caused by low-quality scans or a missing OCR engine. Check the OCR status on the monitoring page.
          </span>
        </Alert>
      ) : null}
    </div>
  );
}
