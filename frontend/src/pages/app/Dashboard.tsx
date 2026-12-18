import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  FileText,
  FolderHeart,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { Badge, EmptyState, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatDate, greetingKey, initials, relativeTime } from "@/lib/utils";
import { conversationsApi } from "@/services/chat";
import { diseasesApi, documentsApi, recordsApi } from "@/services/health";

const quickActions = [
  { to: "/app/chat", label: "Ask the assistant", icon: MessageSquare, tone: "bg-primary-soft text-primary" },
  { to: "/app/symptoms", label: "Check symptoms", icon: Stethoscope, tone: "bg-accent text-accent-foreground" },
  { to: "/app/documents", label: "Upload a report", icon: Upload, tone: "bg-secondary text-secondary-foreground" },
  { to: "/app/diseases", label: "Browse conditions", icon: BookOpen, tone: "bg-muted text-foreground" },
];

export default function Dashboard() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [question, setQuestion] = useState("");

  const conversations = useQuery({ queryKey: ["conversations", { page_size: 5 }], queryFn: () => conversationsApi.list({ page_size: 5 }) });
  const documents = useQuery({ queryKey: ["documents", { page_size: 4 }], queryFn: () => documentsApi.list({ page_size: 4 }) });
  const records = useQuery({ queryKey: ["health-records", { page_size: 1 }], queryFn: () => recordsApi.list({ page_size: 1 }) });
  const diseases = useQuery({ queryKey: ["diseases", { page_size: 4 }], queryFn: () => diseasesApi.list({ page_size: 4 }) });

  const firstName = user?.full_name.split(" ")[0] ?? "there";

  const ask = () => {
    const trimmed = question.trim();
    navigate("/app/chat", { state: trimmed ? { prompt: trimmed } : undefined });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${t(`dashboard.greeting.${greetingKey()}`)}, ${firstName}`}
        description={t("dashboard.subtitle")}
        actions={
          <Link
            to="/app/chat"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted"
          >
            <Sparkles className="h-4 w-4 text-primary" /> {t("nav.chat")}
          </Link>
        }
      />

      <Card className="overflow-hidden">
        <div className="grid gap-4 p-5 md:grid-cols-[1.4fr_0.6fr] md:items-center">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-primary">
              <Sparkles className="h-4 w-4" /> {t("dashboard.askButton")}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") ask();
                }}
                placeholder={t("dashboard.askPlaceholder")}
                aria-label="Ask a health question"
                className="h-11"
              />
              <Button size="lg" onClick={ask} className="sm:w-auto">
                {t("chat.send")} <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              General educational information with sources — not a diagnosis or prescription.
            </p>
          </div>
          <div className="hidden justify-end md:flex">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <ShieldCheck className="h-9 w-9" />
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: "Conversations", value: conversations.data?.total, href: "/app/chat", icon: MessageSquare },
          { label: "Documents", value: documents.data?.total, href: "/app/documents", icon: FileText },
          { label: "Health records", value: records.data?.total, href: "/app/health-records", icon: FolderHeart },
        ].map((stat) => (
          <Link key={stat.label} to={stat.href} className="surface flex items-center justify-between p-4 transition hover:border-primary/30">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</p>
              {stat.value === undefined ? (
                <Skeleton className="mt-2 h-7 w-10" />
              ) : (
                <p className="mt-1 text-2xl font-semibold tabular-nums">{stat.value}</p>
              )}
            </div>
            <stat.icon className="h-5 w-5 text-muted-foreground" />
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t("dashboard.recentConversations")}</CardTitle>
            <Link to="/app/chat" className="text-xs font-medium text-primary hover:underline">
              {t("common.viewAll")}
            </Link>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {conversations.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((key) => (
                  <Skeleton key={key} className="h-14 w-full" />
                ))}
              </div>
            ) : conversations.data && conversations.data.items.length > 0 ? (
              conversations.data.items.map((conversation) => (
                <Link
                  key={conversation.id}
                  to={`/app/chat/${conversation.id}`}
                  className="flex items-center justify-between gap-3 rounded-md border border-transparent px-3 py-2.5 transition hover:border-border hover:bg-muted/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{conversation.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {conversation.last_message_preview ?? "No messages yet"}
                    </p>
                  </div>
                  <div className="flex flex-none items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">{relativeTime(conversation.updated_at)}</span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </Link>
              ))
            ) : (
              <EmptyState
                icon={<MessageSquare className="h-7 w-7" />}
                title={t("dashboard.noConversations")}
                action={
                  <Link to="/app/chat" className="text-sm font-medium text-primary hover:underline">
                    Start a conversation
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.quickActions")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            {quickActions.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className="flex flex-col gap-2 rounded-lg border border-border p-3 text-sm font-medium transition hover:border-primary/30 hover:bg-muted/50"
              >
                <span className={`flex h-8 w-8 items-center justify-center rounded-md ${action.tone}`}>
                  <action.icon className="h-4 w-4" />
                </span>
                {action.label}
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t("dashboard.healthAwareness")}</CardTitle>
            <Link to="/app/diseases" className="text-xs font-medium text-primary hover:underline">
              {t("common.viewAll")}
            </Link>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {diseases.isLoading
              ? [0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-24 w-full" />)
              : diseases.data?.items.map((disease) => (
                  <Link
                    key={disease.id}
                    to={`/app/diseases/${disease.slug}`}
                    className="rounded-lg border border-border p-3 transition hover:border-primary/30 hover:bg-muted/40"
                  >
                    <Badge tone="muted" className="mb-1.5">{disease.category}</Badge>
                    <p className="text-sm font-medium">{disease.name}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{disease.summary}</p>
                  </Link>
                ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t("dashboard.recentDocuments")}</CardTitle>
            <Link to="/app/documents" className="text-xs font-medium text-primary hover:underline">
              {t("common.viewAll")}
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {documents.isLoading ? (
              [0, 1].map((key) => <Skeleton key={key} className="h-12 w-full" />)
            ) : documents.data && documents.data.items.length > 0 ? (
              documents.data.items.map((document) => (
                <Link
                  key={document.id}
                  to={`/app/documents/${document.id}`}
                  className="flex items-center gap-3 rounded-md border border-border p-2.5 transition hover:border-primary/30"
                >
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{document.title}</p>
                    <p className="text-[11px] text-muted-foreground">{formatDate(document.created_at)}</p>
                  </div>
                </Link>
              ))
            ) : (
              <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                {t("dashboard.noDocuments")}
              </p>
            )}
            {user ? (
              <div className="flex items-center gap-2 rounded-md bg-muted/50 p-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-[10px] font-semibold text-white">
                  {initials(user.full_name)}
                </span>
                <p className="truncate text-xs text-muted-foreground">
                  Signed in as <span className="font-medium text-foreground">{user.email}</span>
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-warning/25 bg-warning/5 p-4 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-warning" />
        <p>
          MediGuard AI provides general health information for education. It cannot diagnose conditions,
          prescribe medicines or replace a qualified clinician. If you are experiencing emergency symptoms,
          call your local emergency number now.
        </p>
      </div>
    </div>
  );
}
