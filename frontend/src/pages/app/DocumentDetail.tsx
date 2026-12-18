import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Pencil,
  ScanText,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Badge, Alert, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { cn, formatBytes, formatDateTime } from "@/lib/utils";
import { documentsApi } from "@/services/health";

const flagTone = { normal: "success", high: "warning", low: "warning", unknown: "muted" } as const;

export default function DocumentDetail() {
  const { documentId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [term, setTerm] = useState("");

  const query = useQuery({
    queryKey: ["document", documentId],
    queryFn: () => documentsApi.detail(documentId as string),
    enabled: Boolean(documentId),
    retry: false,
  });

  useEffect(() => {
    if (query.data) setTitle(query.data.title);
  }, [query.data]);

  const rename = useMutation({
    mutationFn: () => documentsApi.rename(documentId as string, title.trim()),
    onSuccess: () => {
      setRenameOpen(false);
      toast.success("Document renamed.");
      void queryClient.invalidateQueries({ queryKey: ["document", documentId] });
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not rename the document."),
  });

  const remove = useMutation({
    mutationFn: () => documentsApi.remove(documentId as string),
    onSuccess: () => {
      toast.success("Document deleted.");
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      navigate("/app/documents");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not delete the document."),
  });

  const confirmValues = useMutation({
    mutationFn: () => {
      const document = query.data;
      if (!document) throw new Error("missing document");
      const values = document.lab_values
        .filter((value) => selected.includes(value.id))
        .map((value) => ({
          test_name: value.test_name,
          raw_value: value.raw_value,
          unit: value.unit,
          reference_range: value.reference_range,
        }));
      return documentsApi.confirmValues(document.id, values);
    },
    onSuccess: () => {
      setSelected([]);
      toast.success("Confirmed values saved to your health records.");
      void queryClient.invalidateQueries({ queryKey: ["document", documentId] });
      void queryClient.invalidateQueries({ queryKey: ["health-records"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save the values."),
  });

  const explain = useMutation({
    mutationFn: () => documentsApi.explainTerm(term.trim()),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "The explanation service is unavailable."),
  });

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-4">
        <Link to="/app/documents" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to documents
        </Link>
        <InlineError message="This document could not be found in your account." />
      </div>
    );
  }

  const document = query.data;
  const unconfirmed = document.lab_values.filter((value) => !value.confirmed);

  return (
    <div className="space-y-5">
      <Link to="/app/documents" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to documents
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={document.status === "ready" ? "success" : document.status === "failed" ? "danger" : "warning"}>
              {document.status}
            </Badge>
            {document.ocr_used ? <Badge tone="warning">Text read with OCR</Badge> : null}
            <span className="text-xs text-muted-foreground">
              {formatBytes(document.size_bytes)} · {document.page_count ?? 1} page{(document.page_count ?? 1) === 1 ? "" : "s"} · uploaded {formatDateTime(document.created_at)}
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{document.title}</h1>
          <p className="text-sm text-muted-foreground">{document.original_filename}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setRenameOpen(true)}>
            <Pencil className="h-4 w-4" /> Rename
          </Button>
          <Button variant="outline" size="sm" onClick={() => void documentsApi.download(document)}>
            <Download className="h-4 w-4" /> Download
          </Button>
          <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4" /> Delete
          </Button>
        </div>
      </div>

      {document.processing_error ? (
        <Alert tone="danger" title="This document could not be fully read">
          {document.processing_error}
        </Alert>
      ) : null}

      <Alert tone="info" title="How to read this page">
        Extracted text may contain errors, especially from scans. Reference ranges are shown only when they were
        printed on your report — they are never invented. Values outside a printed range are highlighted for
        discussion with a clinician, not as a diagnosis.
      </Alert>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ScanText className="h-4 w-4 text-primary" /> Detected measurements
            </CardTitle>
            {unconfirmed.length > 0 ? <Badge tone="warning">{unconfirmed.length} to review</Badge> : null}
          </CardHeader>
          <CardContent>
            {document.lab_values.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                No measurement lines were recognised. You can still read the extracted text and share the
                original document with a clinician.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="py-2 pr-2 font-medium">Confirm</th>
                        <th className="py-2 pr-2 font-medium">Measurement</th>
                        <th className="py-2 pr-2 font-medium">Value</th>
                        <th className="py-2 pr-2 font-medium">Printed range</th>
                        <th className="py-2 font-medium">Flag</th>
                      </tr>
                    </thead>
                    <tbody>
                      {document.lab_values.map((value) => (
                        <tr key={value.id} className="border-b border-border/60 last:border-0">
                          <td className="py-2 pr-2">
                            {value.confirmed ? (
                              <CheckCircle2 className="h-4 w-4 text-success" aria-label="Confirmed" />
                            ) : (
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-[hsl(var(--primary))]"
                                checked={selected.includes(value.id)}
                                onChange={(event) =>
                                  setSelected((current) =>
                                    event.target.checked ? [...current, value.id] : current.filter((id) => id !== value.id),
                                  )
                                }
                                aria-label={`Confirm ${value.test_name}`}
                              />
                            )}
                          </td>
                          <td className="py-2 pr-2 font-medium">{value.test_name}</td>
                          <td className="py-2 pr-2 tabular-nums">
                            {value.raw_value}
                            {value.unit ? <span className="ml-1 text-muted-foreground">{value.unit}</span> : null}
                          </td>
                          <td className="py-2 pr-2 text-muted-foreground">{value.reference_range ?? "Not printed"}</td>
                          <td className="py-2">
                            <Badge tone={flagTone[value.flag]}>{value.flag}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    disabled={selected.length === 0}
                    loading={confirmValues.isPending}
                    onClick={() => confirmValues.mutate()}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Save {selected.length > 0 ? `${selected.length} ` : ""}confirmed value{selected.length === 1 ? "" : "s"}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Saved values appear in Health Records, linked back to this document.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" /> Explain a medical term
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={term}
                  onChange={(event) => setTerm(event.target.value)}
                  placeholder="e.g. haemoglobin, HbA1c, eGFR"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && term.trim().length > 1) explain.mutate();
                  }}
                  aria-label="Medical term to explain"
                />
                <Button variant="secondary" onClick={() => explain.mutate()} loading={explain.isPending} disabled={term.trim().length < 2}>
                  Explain
                </Button>
              </div>
              {explain.data ? (
                <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
                  <p className="font-medium">{explain.data.term}</p>
                  <p className="whitespace-pre-line leading-relaxed text-muted-foreground">{explain.data.explanation}</p>
                  {explain.data.notice ? <p className="text-xs text-warning">{explain.data.notice}</p> : null}
                  <p className="text-xs text-muted-foreground">
                    General explanation only — your own report's printed range and your clinician's assessment
                    remain the reference.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Definitions are educational and never replace the reference range printed on your report.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" /> Extracted text
              </CardTitle>
            </CardHeader>
            <CardContent>
              {document.extracted_text ? (
                <pre className={cn("max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-xs leading-relaxed scrollbar-thin")}>
                  {document.extracted_text}
                </pre>
              ) : (
                <p className="text-sm text-muted-foreground">No text could be extracted from this document.</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                OCR and extraction may misread values. Always check the original document.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        title="Rename document"
        footer={
          <>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>Cancel</Button>
            <Button onClick={() => rename.mutate()} loading={rename.isPending} disabled={title.trim().length === 0}>
              Save
            </Button>
          </>
        }
      >
        <Field label="Document title" htmlFor="rename-title">
          <Input id="rename-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} />
        </Field>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this document?"
        description="The file, its extracted text and its unconfirmed measurements will be removed permanently."
        confirmLabel="Delete document"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
