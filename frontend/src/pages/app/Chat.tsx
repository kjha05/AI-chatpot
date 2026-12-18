import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  ExternalLink,
  History,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Markdown } from "@/components/Markdown";
import { Badge, Alert, EmptyState, InlineError, Skeleton, Spinner } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Select, Textarea } from "@/components/ui/form";
import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError } from "@/lib/api";
import { cn, relativeTime } from "@/lib/utils";
import { chatApi, conversationsApi } from "@/services/chat";
import { languageOptions } from "@/i18n/translations";
import type { ChatMessage, ConversationDetail, Language } from "@/types";

const suggestions = [
  "What can cause a persistent dry cough?",
  "Explain what HbA1c measures in a blood report",
  "How can I reduce my risk of high blood pressure?",
  "When should a fever in an adult be seen by a doctor?",
];

function SourceList({ sources }: { sources: ChatMessage["sources"] }) {
  if (!sources.length) return null;
  return (
    <div className="rounded-md border border-border bg-muted/30 p-3">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" /> Sources used
      </p>
      <ul className="space-y-1.5">
        {sources.map((source) => (
          <li key={source.url} className="text-xs leading-relaxed">
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-start gap-1 font-medium text-primary hover:underline"
            >
              {source.title}
              <ExternalLink className="mt-0.5 h-3 w-3 flex-none" />
            </a>
            <span className="text-muted-foreground"> — {source.publisher}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AssistantMessage({ message }: { message: ChatMessage }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copying is not available in this browser.");
    }
  };

  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-full bg-primary-soft text-primary">
        <Bot className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-2.5">
        {message.safety_level === "emergency" ? (
          <Alert tone="danger" title="Emergency guidance">
            MediGuard stopped the normal conversation because emergency warning signs were detected.
          </Alert>
        ) : null}
        {message.safety_level === "urgent" ? (
          <Alert tone="warning" title="Prompt medical assessment recommended">
            Some symptoms described may need timely clinical review.
          </Alert>
        ) : null}
        <Markdown content={message.content} />
        <SourceList sources={message.sources} />
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-muted hover:text-foreground"
          >
            {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy answer"}
          </button>
          {message.provider === "offline-dev" ? (
            <Badge tone="warning">Offline development summary</Badge>
          ) : message.provider ? (
            <Badge tone="muted">{message.provider === "gemini" ? "Gemini" : message.provider}</Badge>
          ) : null}
          {message.grounded ? <Badge tone="success">Grounded in sources</Badge> : <Badge tone="outline">General information</Badge>}
        </div>
      </div>
    </div>
  );
}

function UserMessage({ message }: { message: ChatMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground">
        {message.content}
      </div>
    </div>
  );
}

function ThinkingBubble() {
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-primary-soft text-primary">
        <Bot className="h-4 w-4" />
      </span>
      <span className="flex items-center gap-2">
        <span className="flex gap-1">
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
        </span>
        Reviewing reference material…
      </span>
    </div>
  );
}

export default function Chat() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage } = useLanguage();
  const queryClient = useQueryClient();
  const initialPrompt = (location.state as { prompt?: string } | null)?.prompt ?? "";
  const [draft, setDraft] = useState(initialPrompt);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const conversationQuery = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => conversationsApi.get(conversationId as string),
    enabled: Boolean(conversationId),
    retry: false,
  });

  const listQuery = useQuery({
    queryKey: ["conversations", { page_size: 50 }],
    queryFn: () => conversationsApi.list({ page_size: 50 }),
  });

  const send = useMutation({
    mutationFn: (message: string) =>
      chatApi.send({ message, conversation_id: conversationId, language: language as Language }),
    onSuccess: (response) => {
      const detail: ConversationDetail = {
        id: response.conversation_id,
        title: response.conversation_title,
        language,
        created_at: response.user_message.created_at,
        updated_at: response.assistant_message.created_at,
        message_count: 2,
        last_message_preview: response.assistant_message.content.slice(0, 140),
        messages: [response.user_message, response.assistant_message],
      };
      const existing = queryClient.getQueryData<ConversationDetail>(["conversation", response.conversation_id]);
      queryClient.setQueryData<ConversationDetail>(["conversation", response.conversation_id], {
        ...(existing ?? detail),
        messages: [...(existing?.messages ?? []), response.user_message, response.assistant_message],
        updated_at: response.assistant_message.created_at,
        last_message_preview: detail.last_message_preview,
      });
      setPendingText(null);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      if (response.notice) toast.info(response.notice, { duration: 7000 });
      if (response.safety.level === "emergency") {
        toast.error("Emergency warning signs detected. Please contact emergency services now.");
      }
      if (!conversationId) {
        navigate(`/app/chat/${response.conversation_id}`, { replace: true });
      }
    },
    onError: (error) => {
      setPendingText(null);
      toast.error(error instanceof ApiError ? error.message : "The assistant could not respond. Please try again.");
    },
  });

  const removeConversation = useMutation({
    mutationFn: (id: string) => conversationsApi.remove(id),
    onSuccess: (_data, id) => {
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      toast.success("Conversation deleted.");
      if (id === conversationId) navigate("/app/chat", { replace: true });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not delete the conversation."),
  });

  const clearAll = useMutation({
    mutationFn: () => conversationsApi.clearAll(),
    onSuccess: () => {
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      toast.success("All conversations deleted.");
      navigate("/app/chat", { replace: true });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not clear your conversations."),
  });

  const messages = conversationQuery.data?.messages ?? [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pendingText, send.isPending]);

  const submit = () => {
    const text = draft.trim();
    if (!text || send.isPending) return;
    setDraft("");
    setPendingText(text);
    send.mutate(text);
  };

  const loadedConversationMissing = conversationQuery.isError && conversationQuery.error instanceof ApiError && conversationQuery.error.status === 404;

  const conversationList = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">History</p>
        <Button variant="ghost" size="sm" onClick={() => navigate("/app/chat")} className="h-7 px-2 text-xs">
          <Plus className="h-3.5 w-3.5" /> New
        </Button>
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-2 scrollbar-thin">
        {listQuery.isLoading ? (
          <div className="space-y-2 px-1 pt-2">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-11" />
            ))}
          </div>
        ) : listQuery.data && listQuery.data.items.length > 0 ? (
          listQuery.data.items.map((conversation) => (
            <div
              key={conversation.id}
              className={cn(
                "group flex items-center gap-1 rounded-md px-2 py-1.5 transition",
                conversation.id === conversationId ? "bg-primary-soft" : "hover:bg-muted",
              )}
            >
              <button
                type="button"
                onClick={() => {
                  navigate(`/app/chat/${conversation.id}`);
                  setHistoryOpen(false);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <p className={cn("truncate text-sm", conversation.id === conversationId ? "font-medium text-primary" : "text-foreground")}>
                  {conversation.title}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{relativeTime(conversation.updated_at)}</p>
              </button>
              <button
                type="button"
                aria-label={`Delete ${conversation.title}`}
                onClick={() => setDeleteTarget(conversation.id)}
                className="hidden h-7 w-7 flex-none items-center justify-center rounded text-muted-foreground hover:bg-card hover:text-destructive group-hover:flex"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        ) : (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">No conversations yet.</p>
        )}
      </div>
      {listQuery.data && listQuery.data.items.length > 0 ? (
        <button
          type="button"
          onClick={() => setDeleteTarget("__all__")}
          className="border-t border-border px-3 py-2 text-left text-[11px] text-muted-foreground hover:text-destructive"
        >
          Clear all conversations
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">MediGuard Assistant</h1>
          <p className="text-sm text-muted-foreground">
            Structured health information with sources. General education only — never a diagnosis.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Assistant language"
            value={language}
            onChange={(event) => setLanguage(event.target.value as Language)}
            className="h-9 w-auto text-sm"
          >
            {languageOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.native}
              </option>
            ))}
          </Select>
          <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setHistoryOpen(true)}>
            <History className="h-4 w-4" /> History
          </Button>
          <Button size="sm" onClick={() => navigate("/app/chat")}>
            <Plus className="h-4 w-4" /> New conversation
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <aside className="hidden max-h-[calc(100vh-13rem)] overflow-hidden rounded-lg border border-border bg-card lg:block">
          {conversationList}
        </aside>

        <section className="flex min-h-[calc(100vh-13rem)] flex-col overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6 scrollbar-thin">
            {conversationQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-16 w-2/3" />
                <Skeleton className="ml-auto h-12 w-1/2" />
                <Skeleton className="h-28 w-3/4" />
              </div>
            ) : loadedConversationMissing ? (
              <InlineError message="This conversation could not be found. It may have been deleted." onRetry={() => navigate("/app/chat")} />
            ) : messages.length === 0 && !pendingText ? (
              <div className="mx-auto max-w-xl space-y-5 py-4">
                <EmptyState
                  className="border-none bg-transparent py-4"
                  icon={<Sparkles className="h-7 w-7" />}
                  title="What would you like to understand?"
                  description="Ask about a symptom, a condition, a medical term or general wellbeing. Answers include curated sources where the knowledge base covers the topic."
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setDraft(suggestion)}
                      className="rounded-md border border-border bg-background p-3 text-left text-sm transition hover:border-primary/40 hover:bg-muted/60"
                    >
                      <MessageSquare className="mb-1.5 h-4 w-4 text-primary" />
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((message) =>
                  message.role === "user" ? <UserMessage key={message.id} message={message} /> : <AssistantMessage key={message.id} message={message} />,
                )}
                {pendingText ? (
                  <>
                    <UserMessage
                      message={{
                        id: "pending-user",
                        role: "user",
                        content: pendingText,
                        sources: [],
                        safety_level: "info",
                        provider: null,
                        model: null,
                        grounded: false,
                        created_at: new Date().toISOString(),
                      }}
                    />
                    <ThinkingBubble />
                  </>
                ) : null}
                {send.isError ? (
                  <div className="text-sm">
                    <Alert tone="danger" title="The assistant could not answer">
                      Nothing was generated in its place. You can retry your message or use the Disease
                      Library and Symptom Guide, which do not depend on the AI provider.
                    </Alert>
                  </div>
                ) : null}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-border bg-card p-3 sm:p-4">
            <div className="flex items-end gap-2">
              <Textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    submit();
                  }
                }}
                rows={1}
                placeholder="Describe your question or concern…"
                className="min-h-[44px] max-h-40 flex-1 resize-none py-3"
                aria-label="Message"
              />
              <Button onClick={submit} disabled={!draft.trim() || send.isPending} className="h-11 px-4">
                {send.isPending ? <Spinner className="h-4 w-4 text-primary-foreground" /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Enter to send · Shift + Enter for a new line</span>
              <span className="flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Not a diagnosis. For emergencies, call your local emergency number.
              </span>
            </div>
          </div>
        </section>
      </div>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen} title="Conversation history" size="sm">
        <div className="max-h-[60vh] overflow-y-auto">{conversationList}</div>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget === "__all__" ? "Delete all conversations?" : "Delete this conversation?"}
        description={
          deleteTarget === "__all__"
            ? "Every conversation and message in your account will be permanently removed. This cannot be undone."
            : "The conversation and all of its messages will be permanently removed."
        }
        confirmLabel="Delete"
        destructive
        loading={removeConversation.isPending || clearAll.isPending}
        onConfirm={() => {
          if (deleteTarget === "__all__") {
            clearAll.mutate();
          } else if (deleteTarget) {
            removeConversation.mutate(deleteTarget);
          }
        }}
      />

      <p className="text-center text-xs text-muted-foreground">
        <Link to="/app/diseases" className="hover:text-foreground">Prefer reading? Browse the disease library</Link>
      </p>
    </div>
  );
}
