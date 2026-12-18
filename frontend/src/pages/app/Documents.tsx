import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileImage, FileText, Search, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Badge, Alert, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { cn, formatBytes, formatDate } from "@/lib/utils";
import { documentsApi } from "@/services/health";
import type { DocumentStatus, MedicalDocument } from "@/types";

const statusTone: Record<DocumentStatus, "success" | "warning" | "danger" | "muted"> = {
  ready: "success",
  processing: "warning",
  pending: "muted",
  failed: "danger",
};

export default function Documents() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MedicalDocument | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const documents = useQuery({
    queryKey: ["documents", { q: search, status }],
    queryFn: () => documentsApi.list({ q: search || undefined, status: status || undefined, page_size: 50 }),
  });
  const ocr = useQuery({ queryKey: ["ocr-status"], queryFn: () => documentsApi.ocrStatus(), staleTime: 5 * 60_000 });

  const remove = useMutation({
    mutationFn: (id: string) => documentsApi.remove(id),
    onSuccess: () => {
      setDeleteTarget(null);
      toast.success("Document deleted.");
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void queryClient.invalidateQueries({ queryKey: ["health-records"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not delete the document."),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Medical Documents"
        description="Upload a report to read its extracted text and review measurements. Values only enter your health records after you confirm them."
        actions={
          <Button onClick={() => setUploadOpen(true)}>
            <Upload className="h-4 w-4" /> Upload document
          </Button>
        }
      />

      {ocr.data && !ocr.data.ocr_available ? (
        <Alert tone="warning" title="Scanned images cannot be read on this server">
          PDFs with selectable text work normally. OCR ({"Tesseract"}) is not installed here, so image uploads and
          scanned pages will not produce text. {ocr.data.message}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search your documents"
            className="pl-9"
            aria-label="Search documents"
          />
        </div>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="sm:w-44" aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="ready">Ready</option>
          <option value="failed">Failed</option>
          <option value="processing">Processing</option>
        </Select>
      </div>

      {documents.isError ? (
        <InlineError message="Your documents could not be loaded." onRetry={() => documents.refetch()} />
      ) : documents.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-28" />
          ))}
        </div>
      ) : documents.data && documents.data.items.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {documents.data.items.map((document) => (
            <Card key={document.id} className="transition hover:border-primary/30">
              <CardContent className="flex h-full flex-col gap-3 pt-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-primary-soft text-primary">
                      {document.mime_type === "application/pdf" ? <FileText className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0">
                      <Link to={`/app/documents/${document.id}`} className="block truncate font-medium hover:text-primary">
                        {document.title}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{document.original_filename}</p>
                    </div>
                  </div>
                  <Badge tone={statusTone[document.status]}>{document.status}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{formatBytes(document.size_bytes)}</span>
                  <span>·</span>
                  <span>{formatDate(document.created_at)}</span>
                  <span>·</span>
                  <span>{document.lab_value_count} measured value{document.lab_value_count === 1 ? "" : "s"}</span>
                  {document.ocr_used ? <Badge tone="warning">OCR</Badge> : null}
                </div>
                {document.processing_error ? (
                  <p className="rounded bg-destructive/5 p-2 text-xs text-destructive">{document.processing_error}</p>
                ) : null}
                <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
                  <Link to={`/app/documents/${document.id}`} className="text-sm font-medium text-primary hover:underline">
                    Review extracted content
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${document.title}`}
                    onClick={() => setDeleteTarget(document)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<FileText className="h-8 w-8" />}
          title={search || status ? "No documents match your filters" : "No documents yet"}
          description="Upload a lab report or discharge summary (PDF, JPG or PNG) to read its text and review measurements."
          action={
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="h-4 w-4" /> Upload document
            </Button>
          }
        />
      )}

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        maxMb={ocr.data?.max_upload_mb ?? 15}
        onUploaded={(id) => {
          setUploadOpen(false);
          void queryClient.invalidateQueries({ queryKey: ["documents"] });
          navigate(`/app/documents/${id}`);
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this document?"
        description={`“${deleteTarget?.title ?? ""}” and its extracted text will be permanently removed. Health records you confirmed earlier will keep their notes.`}
        confirmLabel="Delete document"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function UploadDialog({
  open,
  onOpenChange,
  maxMb,
  onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  maxMb: number;
  onUploaded: (id: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [consent, setConsent] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: () => documentsApi.upload(file as File, title.trim(), consent),
    onSuccess: (document) => {
      toast.success("Document processed.");
      setFile(null);
      setTitle("");
      setConsent(false);
      onUploaded(document.id);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "The upload failed. Please try again."),
  });

  const chooseFile = (candidate: File | null) => {
    setError(null);
    if (!candidate) return;
    const allowed = ["application/pdf", "image/jpeg", "image/png"];
    if (!allowed.includes(candidate.type)) {
      setError("Only PDF, JPG or PNG files are supported.");
      return;
    }
    if (candidate.size > maxMb * 1024 * 1024) {
      setError(`Files must be ${maxMb} MB or smaller.`);
      return;
    }
    setFile(candidate);
    if (!title) setTitle(candidate.name.replace(/\.[^.]+$/, ""));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setFile(null);
          setError(null);
        }
        onOpenChange(next);
      }}
      title="Upload a medical document"
      description="PDF, JPG or PNG. Files are stored privately under your account."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => upload.mutate()} disabled={!file || !consent} loading={upload.isPending}>
            Upload and process
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            chooseFile(event.dataTransfer.files?.[0] ?? null);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition",
            dragging ? "border-primary bg-primary-soft/50" : "border-border bg-muted/20",
          )}
        >
          <Upload className="h-6 w-6 text-primary" />
          <p className="text-sm font-medium">{file ? file.name : "Drop a file here, or choose one"}</p>
          <p className="text-xs text-muted-foreground">{file ? formatBytes(file.size) : `PDF, JPG or PNG · up to ${maxMb} MB`}</p>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="hidden"
            onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
          />
          <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
            Choose file
          </Button>
        </div>
        <Field label="Document title" htmlFor="document-title" hint="Used in your health records.">
          <Input id="document-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="e.g. Annual blood report" />
        </Field>
        <Checkbox
          checked={consent}
          onChange={setConsent}
          label="I understand this report is processed on the server, extracted text may contain OCR errors, and no diagnosis can be made from it."
        />
        <p className="rounded-md bg-muted/60 p-2.5 text-xs leading-relaxed text-muted-foreground">
          Extracted values are not saved to your health record automatically. You will review and confirm each
          value first. MediGuard AI does not send the document itself to an external AI provider.
        </p>
      </div>
    </Dialog>
  );
}
