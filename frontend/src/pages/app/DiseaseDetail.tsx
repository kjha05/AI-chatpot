import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  HeartPulse,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Badge, InlineError, Skeleton } from "@/components/ui/feedback";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";
import { diseasesApi } from "@/services/health";

function Section({ title, icon, items }: { title: string; icon: React.ReactNode; items: string[] }) {
  if (!items.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {icon} {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1.5 text-sm leading-relaxed text-muted-foreground">
          {items.map((item) => (
            <li key={item} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-primary/60" />
              {item}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function DiseaseDetail() {
  const { slug } = useParams();
  const query = useQuery({
    queryKey: ["disease", slug],
    queryFn: () => diseasesApi.detail(slug as string),
    enabled: Boolean(slug),
    retry: false,
  });

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-4">
        <Link to="/app/diseases" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to library
        </Link>
        <InlineError message="This condition could not be found, or it is not currently published." />
      </div>
    );
  }

  const disease = query.data;

  return (
    <div className="space-y-5">
      <Link to="/app/diseases" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to library
      </Link>

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">{disease.category}</Badge>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarCheck className="h-3.5 w-3.5" /> Last reviewed {formatDate(disease.last_reviewed_at)}
          </span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{disease.name}</h1>
        <p className="max-w-3xl text-[0.95rem] leading-relaxed text-muted-foreground">{disease.summary}</p>
      </header>

      <div className="flex items-start gap-3 rounded-lg border border-warning/25 bg-warning/5 p-4 text-xs leading-relaxed text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-4 w-4 flex-none text-warning" />
        <p>
          This page is general health education and cannot tell you whether you have this condition. Diagnosis
          requires an assessment by a qualified healthcare professional. If symptoms are severe or worsening,
          seek medical care promptly.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_0.85fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" /> Overview
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-line text-[0.95rem] leading-relaxed text-muted-foreground">{disease.overview}</p>
            </CardContent>
          </Card>

          {disease.treatment_info ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HeartPulse className="h-4 w-4 text-primary" /> General treatment information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-[0.95rem] leading-relaxed text-muted-foreground">{disease.treatment_info}</p>
                <p className="mt-2 rounded-md bg-muted/60 p-2.5 text-xs text-muted-foreground">
                  MediGuard AI does not prescribe medication or dosages. Treatment decisions belong to your
                  clinician.
                </p>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-warning" /> When to seek medical attention
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1.5 text-sm leading-relaxed">
                {disease.when_to_seek_care.map((item) => (
                  <li key={item} className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-warning/80" /> {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" /> References
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {disease.references.length > 0 ? (
                disease.references.map((reference) => (
                  <a
                    key={reference.id}
                    href={reference.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-3 rounded-md border border-border p-3 text-sm transition hover:border-primary/30 hover:bg-muted/40"
                  >
                    <span>
                      <span className="font-medium text-foreground">{reference.title}</span>
                      <span className="block text-xs text-muted-foreground">{reference.publisher}</span>
                    </span>
                    <ExternalLink className="mt-0.5 h-4 w-4 flex-none text-muted-foreground" />
                  </a>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No references are listed for this entry.</p>
              )}
              {disease.reviewed_by ? (
                <p className="pt-1 text-xs text-muted-foreground">Reviewed by: {disease.reviewed_by}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                References link to third-party health organisations. MediGuard AI summarises them editorially and
                does not control their content.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Section title="Common symptoms" icon={<Stethoscope className="h-4 w-4 text-primary" />} items={disease.symptoms} />
          <Section title="Risk factors" icon={<AlertTriangle className="h-4 w-4 text-primary" />} items={disease.risk_factors} />
          <Section title="Prevention" icon={<CheckCircle2 className="h-4 w-4 text-primary" />} items={disease.prevention} />
        </div>
      </div>
    </div>
  );
}
