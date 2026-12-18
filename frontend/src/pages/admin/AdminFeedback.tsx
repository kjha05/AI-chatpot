import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, MessageSquare } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import type { FeedbackItem } from "@/types";

export default function AdminFeedback() {
  const [status, setStatus] = useState("open");
  const [target, setTarget] = useState<FeedbackItem | null>(null);
  const [note, setNote] = useState("");
  const queryClient = useQueryClient();

  const feedback = useQuery({
    queryKey: ["admin-feedback", status],
    queryFn: () => adminApi.feedback({ status: status || undefined, page_size: 50 }),
  });

  const resolve = useMutation({
    mutationFn: () => adminApi.resolveFeedback(target?.id as string, note),
    onSuccess: () => {
      setTarget(null);
      setNote("");
      toast.success("Feedback resolved. The user has been notified.");
      void queryClient.invalidateQueries({ queryKey: ["admin-feedback"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update the feedback."),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Feedback submitted by users. Resolving a thread sends the user an in-app notification with your note.
        </p>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="sm:w-44" aria-label="Filter by status">
          <option value="">All feedback</option>
          <option value="open">Open</option>
          <option value="resolved">Resolved</option>
        </Select>
      </div>

      {feedback.isError ? (
        <InlineError message="Feedback could not be loaded." onRetry={() => feedback.refetch()} />
      ) : feedback.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : feedback.data && feedback.data.items.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {feedback.data.items.map((item) => (
            <Card key={item.id}>
              <CardContent className="space-y-2 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={item.status === "open" ? "warning" : "success"}>{item.status}</Badge>
                    <Badge tone="muted">{item.category}</Badge>
                    {item.rating ? <Badge tone="outline">{item.rating}/5</Badge> : null}
                  </div>
                  <span className="text-xs text-muted-foreground">{formatDateTime(item.created_at)}</span>
                </div>
                <p className="text-sm leading-relaxed">{item.message}</p>
                {item.user_email ? <p className="text-xs text-muted-foreground">From {item.user_email}</p> : null}
                {item.admin_note ? (
                  <p className="rounded bg-muted/60 p-2 text-xs text-muted-foreground">Admin note: {item.admin_note}</p>
                ) : null}
                {item.status === "open" ? (
                  <Button size="sm" variant="outline" onClick={() => { setTarget(item); setNote(""); }}>
                    <CheckCircle2 className="h-4 w-4" /> Resolve
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState icon={<MessageSquare className="h-7 w-7" />} title="No feedback in this view" description="User feedback submitted from Settings appears here." />
      )}

      <Dialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title="Resolve feedback"
        description="Add an optional note. The user receives an in-app notification with your message."
        footer={
          <>
            <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
            <Button onClick={() => resolve.mutate()} loading={resolve.isPending}>Resolve and notify</Button>
          </>
        }
      >
        <Field label="Note to the user" htmlFor="feedback-note" hint="Optional — leave blank for a generic acknowledgement.">
          <Textarea id="feedback-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} />
        </Field>
      </Dialog>
    </div>
  );
}
