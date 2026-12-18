import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FolderHeart, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Badge, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { documentsApi, recordsApi } from "@/services/health";
import type { HealthRecord } from "@/types";

const categories = [
  { value: "note", label: "Personal note" },
  { value: "report", label: "Medical report" },
  { value: "lab_result", label: "Lab result" },
  { value: "prescription", label: "Prescription" },
  { value: "imaging", label: "Imaging" },
  { value: "vaccination", label: "Vaccination" },
  { value: "consultation", label: "Consultation" },
  { value: "other", label: "Other" },
];

const categoryLabels = Object.fromEntries(categories.map((item) => [item.value, item.label]));

export default function HealthRecords() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<HealthRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HealthRecord | null>(null);
  const queryClient = useQueryClient();

  const records = useQuery({
    queryKey: ["health-records", { q: search, category }],
    queryFn: () => recordsApi.list({ q: search || undefined, category: category || undefined, page_size: 50 }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => recordsApi.remove(id),
    onSuccess: () => {
      setDeleteTarget(null);
      toast.success("Record deleted.");
      void queryClient.invalidateQueries({ queryKey: ["health-records"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not delete the record."),
  });

  const openCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Health Records"
        description="Your private collection of documents, confirmed measurements and personal notes. Only you can access these records."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add record
          </Button>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search records" className="pl-9" aria-label="Search health records" />
        </div>
        <Select value={category} onChange={(event) => setCategory(event.target.value)} className="sm:w-52" aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
      </div>

      {records.isError ? (
        <InlineError message="Your health records could not be loaded." onRetry={() => records.refetch()} />
      ) : records.isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-24" />
          ))}
        </div>
      ) : records.data && records.data.items.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {records.data.items.map((record) => (
            <Card key={record.id}>
              <CardContent className="flex h-full flex-col gap-2 pt-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone="primary">{categoryLabels[record.category] ?? record.category}</Badge>
                      {record.tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{tag}</span>
                      ))}
                    </div>
                    <p className="truncate font-medium">{record.title}</p>
                  </div>
                  <div className="flex flex-none gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${record.title}`} onClick={() => { setEditing(record); setEditorOpen(true); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${record.title}`} className="text-muted-foreground hover:text-destructive" onClick={() => setDeleteTarget(record)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {record.notes ? <p className="line-clamp-3 text-sm text-muted-foreground">{record.notes}</p> : null}
                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-muted-foreground">
                  <span>{record.recorded_on ? formatDate(record.recorded_on) : `Added ${formatDate(record.created_at)}`}</span>
                  {record.document_id ? (
                    <>
                      <span>·</span>
                      <Link to={`/app/documents/${record.document_id}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                        <FileText className="h-3.5 w-3.5" /> {record.document_title ?? "Linked document"}
                      </Link>
                    </>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<FolderHeart className="h-8 w-8" />}
          title={search || category ? "No records match your filters" : "No health records yet"}
          description="Add a personal note, or save confirmed measurements from an uploaded document. MediGuard AI never creates records from chat conversations."
          action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> Add your first record</Button>}
        />
      )}

      <RecordEditor open={editorOpen} onOpenChange={setEditorOpen} record={editing} />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this record?"
        description={`“${deleteTarget?.title ?? ""}” will be permanently removed from your health records. Linked document files are not deleted.`}
        confirmLabel="Delete record"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function RecordEditor({
  open,
  onOpenChange,
  record,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: HealthRecord | null;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("note");
  const [notes, setNotes] = useState("");
  const [recordedOn, setRecordedOn] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);

  const documents = useQuery({ queryKey: ["documents", { page_size: 50 }], queryFn: () => documentsApi.list({ page_size: 50 }), enabled: open });

  useEffect(() => {
    if (!open) return;
    setTitle(record?.title ?? "");
    setCategory(record?.category ?? "note");
    setNotes(record?.notes ?? "");
    setRecordedOn(record?.recorded_on ?? "");
    setDocumentId(record?.document_id ?? "");
    setTags((record?.tags ?? []).join(", "));
    setError(null);
  }, [open, record]);

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        category,
        notes: notes.trim() || null,
        recorded_on: recordedOn || null,
        document_id: documentId || null,
        tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 10),
      };
      return record ? recordsApi.update(record.id, payload) : recordsApi.create(payload);
    },
    onSuccess: () => {
      onOpenChange(false);
      toast.success(record ? "Record updated." : "Record saved.");
      void queryClient.invalidateQueries({ queryKey: ["health-records"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not save the record."),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={record ? "Edit health record" : "Add a health record"}
      description="Records are private to your account. Do not include information you would not want stored."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={title.trim().length === 0}>
            {record ? "Save changes" : "Save record"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded-md bg-destructive/5 p-2.5 text-sm text-destructive">{error}</p> : null}
        <Field label="Title" htmlFor="record-title" required>
          <Input id="record-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="e.g. Blood pressure readings — March" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category" htmlFor="record-category">
            <Select id="record-category" value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Date" htmlFor="record-date" hint="Optional">
            <Input id="record-date" type="date" value={recordedOn} onChange={(event) => setRecordedOn(event.target.value)} />
          </Field>
        </div>
        <Field label="Notes" htmlFor="record-notes" hint="Keep it factual; this is not medical advice.">
          <Textarea id="record-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={4000} className="min-h-[90px]" />
        </Field>
        <Field label="Link a document" htmlFor="record-document" hint="Optional">
          <Select id="record-document" value={documentId} onChange={(event) => setDocumentId(event.target.value)}>
            <option value="">No linked document</option>
            {documents.data?.items.map((document) => (
              <option key={document.id} value={document.id}>{document.title}</option>
            ))}
          </Select>
        </Field>
        <Field label="Tags" htmlFor="record-tags" hint="Comma separated, e.g. blood pressure, home readings">
          <Input id="record-tags" value={tags} onChange={(event) => setTags(event.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
