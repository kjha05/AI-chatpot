import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Plus, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/utils";
import { adminApi } from "@/services/admin";

const statusTone = { published: "success", draft: "muted", in_review: "warning", archived: "danger" } as const;

const emptyForm = {
  slug: "",
  name: "",
  category: "",
  summary: "",
  overview: "",
  symptoms: "",
  risk_factors: "",
  prevention: "",
  treatment_info: "",
  when_to_seek_care: "",
  references: "",
};

export default function AdminDiseases() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const diseases = useQuery({
    queryKey: ["admin-diseases", search, status],
    queryFn: () => adminApi.diseases({ q: search || undefined, status: status || undefined, page_size: 50 }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-diseases"] });
    void queryClient.invalidateQueries({ queryKey: ["diseases"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
  };

  const setStatusFor = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) => adminApi.updateDisease(id, { status: next }),
    onSuccess: (disease) => {
      toast.success(`“${disease.name}” is now ${disease.status}.`);
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["admin-health"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update the entry."),
  });

  const reindex = useMutation({
    mutationFn: (id: string) => adminApi.reindexDisease(id),
    onSuccess: (result) => {
      toast.success(`Re-indexed ${result.chunks_created} chunk(s).`);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Re-indexing failed."),
  });

  const create = useMutation({
    mutationFn: () => {
      const references = form.references
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [title, publisher, url] = line.split("|").map((part) => part.trim());
          return { title, publisher, url };
        });
      return adminApi.createDisease({
        slug: form.slug.trim(),
        name: form.name.trim(),
        category: form.category.trim(),
        summary: form.summary.trim(),
        overview: form.overview.trim(),
        symptoms: form.symptoms.split("\n").map((s) => s.trim()).filter(Boolean),
        risk_factors: form.risk_factors.split("\n").map((s) => s.trim()).filter(Boolean),
        prevention: form.prevention.split("\n").map((s) => s.trim()).filter(Boolean),
        treatment_info: form.treatment_info.trim(),
        when_to_seek_care: form.when_to_seek_care.split("\n").map((s) => s.trim()).filter(Boolean),
        references,
        status: "draft",
      });
    },
    onSuccess: (disease) => {
      setCreateOpen(false);
      setForm(emptyForm);
      setFormError(null);
      toast.success(`Draft created for “${disease.name}”. Publish it when reviewed.`);
      invalidate();
    },
    onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not create the entry."),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search entries" className="pl-9" aria-label="Search disease entries" />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="sm:w-44" aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="in_review">In review</option>
            <option value="archived">Archived</option>
          </Select>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New entry
        </Button>
      </div>

      {diseases.isError ? (
        <InlineError message="Entries could not be loaded." onRetry={() => diseases.refetch()} />
      ) : diseases.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : diseases.data && diseases.data.items.length > 0 ? (
        <Card>
          <CardContent className="overflow-x-auto pt-5">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">Entry</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 pr-3 font-medium">Last reviewed</th>
                  <th className="pb-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {diseases.data.items.map((disease) => (
                  <tr key={disease.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium">{disease.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {disease.category} · /{disease.slug}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={statusTone[disease.status as keyof typeof statusTone] ?? "muted"}>{disease.status}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{formatDate(disease.last_reviewed_at)}</td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {disease.status === "published" ? (
                          <>
                            <Link to={`/app/diseases/${disease.slug}`} className="inline-flex h-8 items-center rounded-md border border-border px-2.5 text-xs font-medium hover:bg-muted">
                              View
                            </Link>
                            <Button variant="outline" size="sm" onClick={() => reindex.mutate(disease.id)} loading={reindex.isPending}>
                              <RefreshCw className="h-3.5 w-3.5" /> Re-index
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setStatusFor.mutate({ id: disease.id, next: "draft" })}>
                              Unpublish
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" onClick={() => setStatusFor.mutate({ id: disease.id, next: "published" })} loading={setStatusFor.isPending}>
                            Publish
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : (
        <EmptyState icon={<BookOpen className="h-7 w-7" />} title="No entries match your filters" />
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Publishing an entry records a review date and re-indexes its content for retrieval. Unpublishing removes it
        from the public library and from new retrieval results on the next index refresh.
      </p>

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create a disease entry"
        description="Entries start as drafts. Add references from authoritative sources (WHO, CDC, NHS, national programmes) — never invented links."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!form.slug || !form.name || !form.category || !form.summary || !form.overview}>
              Create draft
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError ? <p className="rounded-md bg-destructive/5 p-2.5 text-sm text-destructive">{formError}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Slug" htmlFor="disease-slug" hint="Lowercase letters, numbers and hyphens." required>
              <Input id="disease-slug" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} placeholder="seasonal-allergy" />
            </Field>
            <Field label="Name" htmlFor="disease-name" required>
              <Input id="disease-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </Field>
            <Field label="Category" htmlFor="disease-category" required>
              <Input id="disease-category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="Respiratory diseases" />
            </Field>
            <Field label="Summary" htmlFor="disease-summary" required>
              <Input id="disease-summary" value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} maxLength={400} />
            </Field>
          </div>
          <Field label="Overview" htmlFor="disease-overview" required>
            <Textarea id="disease-overview" value={form.overview} onChange={(event) => setForm({ ...form, overview: event.target.value })} className="min-h-[90px]" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Symptoms (one per line)" htmlFor="disease-symptoms">
              <Textarea id="disease-symptoms" value={form.symptoms} onChange={(event) => setForm({ ...form, symptoms: event.target.value })} />
            </Field>
            <Field label="Risk factors (one per line)" htmlFor="disease-risks">
              <Textarea id="disease-risks" value={form.risk_factors} onChange={(event) => setForm({ ...form, risk_factors: event.target.value })} />
            </Field>
            <Field label="Prevention (one per line)" htmlFor="disease-prevention">
              <Textarea id="disease-prevention" value={form.prevention} onChange={(event) => setForm({ ...form, prevention: event.target.value })} />
            </Field>
            <Field label="When to seek care (one per line)" htmlFor="disease-seek">
              <Textarea id="disease-seek" value={form.when_to_seek_care} onChange={(event) => setForm({ ...form, when_to_seek_care: event.target.value })} />
            </Field>
          </div>
          <Field label="General treatment information" htmlFor="disease-treatment" hint="No dosages or prescribing. General information only.">
            <Textarea id="disease-treatment" value={form.treatment_info} onChange={(event) => setForm({ ...form, treatment_info: event.target.value })} />
          </Field>
          <Field label="References" htmlFor="disease-refs" hint="One per line: Title | Publisher | https://url">
            <Textarea
              id="disease-refs"
              value={form.references}
              onChange={(event) => setForm({ ...form, references: event.target.value })}
              placeholder="Asthma fact sheet | World Health Organization | https://www.who.int/news-room/fact-sheets/detail/asthma"
            />
          </Field>
          <p className="text-xs text-muted-foreground">Created {formatDateTime(new Date().toISOString())} · reviewer recorded on publication.</p>
        </div>
      </Dialog>
    </div>
  );
}
