import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Database, ExternalLink, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, Alert, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import type { KnowledgeSource } from "@/types";

export default function AdminKnowledge() {
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeSource | null>(null);
  const [form, setForm] = useState({ title: "", publisher: "", url: "", license_note: "", content: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const sources = useQuery({ queryKey: ["admin-knowledge"], queryFn: () => adminApi.knowledge() });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-knowledge"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
  };

  const create = useMutation({
    mutationFn: () => adminApi.createKnowledge({ ...form, license_note: form.license_note || undefined }),
    onSuccess: (result) => {
      setCreateOpen(false);
      setForm({ title: "", publisher: "", url: "", license_note: "", content: "" });
      setFormError(null);
      toast.success(`Source indexed into ${result.chunks_created} chunk(s).`);
      invalidate();
    },
    onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not ingest the source."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteKnowledge(id),
    onSuccess: () => {
      setDeleteTarget(null);
      toast.success("Knowledge source deleted.");
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not delete the source."),
  });

  const reindexAll = useMutation({
    mutationFn: () => adminApi.reindexAll(),
    onSuccess: (result) => {
      toast.success(`Re-indexed ${result.chunks_created} chunk(s) across published diseases.`);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Re-indexing failed."),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Approved reference content used for retrieval-augmented answers. Content is chunked, embedded and
          stored with its publisher and URL so answers can cite it.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => reindexAll.mutate()} loading={reindexAll.isPending}>
            <RefreshCw className="h-4 w-4" /> Re-index diseases
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Add source
          </Button>
        </div>
      </div>

      <Alert tone="info" title="Embedding model matters">
        Vectors from different embedding models are never compared. If you change the embedding provider (for
        example from the local hashing provider to Gemini), re-index the whole knowledge base so every chunk uses
        the same model.
      </Alert>

      {sources.isError ? (
        <InlineError message="Knowledge sources could not be loaded." onRetry={() => sources.refetch()} />
      ) : sources.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : sources.data && sources.data.length > 0 ? (
        <Card>
          <CardContent className="overflow-x-auto pt-5">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">Source</th>
                  <th className="pb-2 pr-3 font-medium">Publisher</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 pr-3 font-medium">Chunks</th>
                  <th className="pb-2 pr-3 font-medium">Added</th>
                  <th className="pb-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sources.data.map((source) => (
                  <tr key={source.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3">
                      <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                        {source.title}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {source.license_note ? <p className="mt-0.5 text-xs text-muted-foreground">{source.license_note}</p> : null}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{source.publisher}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={source.status === "published" ? "success" : "muted"}>{source.status}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{source.chunk_count}</td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{formatDate(source.created_at)}</td>
                    <td className="py-2.5">
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" aria-label={`Delete ${source.title}`} onClick={() => setDeleteTarget(source)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : (
        <EmptyState icon={<Database className="h-7 w-7" />} title="No knowledge sources yet" description="Add approved reference text to enable source-grounded answers." />
      )}

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Add an approved knowledge source"
        description="Paste text you are permitted to use, with its publisher and URL. Only approved, accurate content should be indexed."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              onClick={() => create.mutate()}
              loading={create.isPending}
              disabled={form.title.length < 3 || form.publisher.length < 2 || form.url.length < 8 || form.content.length < 40}
            >
              Chunk and index
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError ? <p className="rounded-md bg-destructive/5 p-2.5 text-sm text-destructive">{formError}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" htmlFor="source-title" required>
              <Input id="source-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={200} />
            </Field>
            <Field label="Publisher" htmlFor="source-publisher" required>
              <Input id="source-publisher" value={form.publisher} onChange={(event) => setForm({ ...form, publisher: event.target.value })} maxLength={160} />
            </Field>
          </div>
          <Field label="URL" htmlFor="source-url" required>
            <Input id="source-url" value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://www.who.int/…" />
          </Field>
          <Field label="Licence note" htmlFor="source-licence" hint="How the material may be used, e.g. editorial summary.">
            <Input id="source-licence" value={form.license_note} onChange={(event) => setForm({ ...form, license_note: event.target.value })} maxLength={300} />
          </Field>
          <Field label="Approved content" htmlFor="source-content" hint="At least 40 characters. Long text is split into overlapping chunks." required>
            <Textarea id="source-content" value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} className="min-h-[180px]" />
          </Field>
        </div>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this knowledge source?"
        description={`“${deleteTarget?.title ?? ""}” and all of its embedded chunks will be removed. Answers will no longer cite it.`}
        confirmLabel="Delete source"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}
