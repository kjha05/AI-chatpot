import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Search, ShieldAlert, Stethoscope, X } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Badge, Alert, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { symptomsApi } from "@/services/health";
import type { Language, SymptomCheckResponse } from "@/types";

const durationOptions = [
  { value: "today", label: "Today" },
  { value: "few_days", label: "A few days" },
  { value: "week", label: "About a week" },
  { value: "weeks", label: "A few weeks" },
  { value: "months", label: "Months" },
  { value: "unknown", label: "Not sure" },
];

const severityOptions = [
  { value: "mild", label: "Mild — noticeable but manageable" },
  { value: "moderate", label: "Moderate — affecting daily activity" },
  { value: "severe", label: "Severe — hard to cope with" },
];

export default function Symptoms() {
  const { language } = useLanguage();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [freeText, setFreeText] = useState("");
  const [duration, setDuration] = useState("few_days");
  const [severity, setSeverity] = useState("mild");
  const [ageGroup, setAgeGroup] = useState("adult");
  const [hasFever, setHasFever] = useState<"yes" | "no" | "unsure">("unsure");
  const [result, setResult] = useState<SymptomCheckResponse | null>(null);

  const catalogue = useQuery({ queryKey: ["symptoms", search], queryFn: () => symptomsApi.list({ q: search || undefined }) });

  const check = useMutation({
    mutationFn: () =>
      symptomsApi.check({
        symptom_slugs: selected,
        free_text: freeText.trim() || undefined,
        duration,
        severity,
        age_group: ageGroup,
        has_fever: hasFever === "unsure" ? null : hasFever === "yes",
        language: language as Language,
      }),
    onSuccess: (data) => setResult(data),
  });

  const toggle = (slug: string) => {
    setSelected((current) => (current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug]));
  };

  const selectedSymptoms = useMemo(
    () => catalogue.data?.filter((symptom) => selected.includes(symptom.slug)) ?? [],
    [catalogue.data, selected],
  );

  const urgencyTone =
    result?.urgency.level === "emergency" ? "danger" : result?.urgency.level === "urgent" ? "warning" : "success";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Symptom Guide"
        description="Combine what you are feeling with duration and severity to understand whether you need emergency, urgent or routine care. This is education, not a diagnosis."
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-primary" /> Describe your symptoms
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Select any symptoms you have</p>
                {selected.length > 0 ? (
                  <button type="button" onClick={() => setSelected([])} className="text-xs text-muted-foreground hover:text-foreground">
                    Clear ({selected.length})
                  </button>
                ) : null}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search symptoms (e.g. cough, dizziness)"
                  className="pl-9"
                  aria-label="Search symptoms"
                />
              </div>
              {selected.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedSymptoms.map((symptom) => (
                    <span key={symptom.slug} className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
                      {symptom.name}
                      <button type="button" onClick={() => toggle(symptom.slug)} aria-label={`Remove ${symptom.name}`}>
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="max-h-56 overflow-y-auto rounded-md border border-border p-1.5 scrollbar-thin">
                {catalogue.isLoading ? (
                  <div className="space-y-1.5 p-1">
                    {[0, 1, 2, 3].map((key) => (
                      <Skeleton key={key} className="h-9" />
                    ))}
                  </div>
                ) : catalogue.data && catalogue.data.length > 0 ? (
                  catalogue.data.map((symptom) => {
                    const active = selected.includes(symptom.slug);
                    return (
                      <button
                        key={symptom.slug}
                        type="button"
                        onClick={() => toggle(symptom.slug)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-sm transition",
                          active ? "bg-primary-soft text-primary" : "hover:bg-muted",
                        )}
                      >
                        <span className="truncate">{symptom.name}</span>
                        {symptom.is_red_flag ? (
                          <AlertTriangle className="h-3.5 w-3.5 flex-none text-warning" aria-label="Emergency warning sign" />
                        ) : null}
                      </button>
                    );
                  })
                ) : (
                  <p className="px-3 py-4 text-center text-xs text-muted-foreground">No symptoms match that search.</p>
                )}
              </div>
            </div>

            <Field label="Describe it in your own words" htmlFor="free-text" hint="Optional, but helps our safety rules.">
              <Textarea
                id="free-text"
                value={freeText}
                onChange={(event) => setFreeText(event.target.value)}
                placeholder="e.g. Sharp headache since yesterday evening, worse when I stand up"
                maxLength={1500}
                className="min-h-[80px]"
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="How long have you had this?" htmlFor="duration">
                <Select id="duration" value={duration} onChange={(event) => setDuration(event.target.value)}>
                  {durationOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="How severe does it feel?" htmlFor="severity">
                <Select id="severity" value={severity} onChange={(event) => setSeverity(event.target.value)}>
                  {severityOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Who is this about?" htmlFor="age-group">
                <Select id="age-group" value={ageGroup} onChange={(event) => setAgeGroup(event.target.value)}>
                  <option value="adult">An adult</option>
                  <option value="child">A child</option>
                  <option value="older_adult">An older adult</option>
                  <option value="unspecified">Prefer not to say</option>
                </Select>
              </Field>
              <Field label="Any fever?" htmlFor="fever">
                <Select id="fever" value={hasFever} onChange={(event) => setHasFever(event.target.value as typeof hasFever)}>
                  <option value="unsure">Not sure</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </Select>
              </Field>
            </div>

            {check.isError ? (
              <InlineError
                message={check.error instanceof ApiError ? check.error.message : "We could not generate guidance."}
                onRetry={() => check.mutate()}
              />
            ) : null}

            <Button className="w-full" onClick={() => check.mutate()} loading={check.isPending} disabled={selected.length === 0 && freeText.trim().length < 8}>
              Show guidance
            </Button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              If you have chest pain, severe breathing difficulty, sudden weakness, heavy bleeding or thoughts
              of self-harm, contact emergency services immediately instead of using this tool.
            </p>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {!result && !check.isPending ? (
            <Card className="h-full">
              <CardContent className="flex h-full min-h-[420px] items-center justify-center pt-5">
                <EmptyState
                  className="border-none bg-transparent"
                  icon={<ShieldAlert className="h-8 w-8" />}
                  title="Guidance appears here"
                  description="Select symptoms and tell us how long they have lasted. We combine explicit emergency rules with your answers — we do not predict diseases."
                />
              </CardContent>
            </Card>
          ) : null}

          {check.isPending ? (
            <Card>
              <CardContent className="space-y-3 pt-5">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-24 w-full" />
              </CardContent>
            </Card>
          ) : null}

          {result ? (
            <>
              <Alert
                tone={urgencyTone as "danger" | "warning" | "success"}
                title={result.urgency.headline}
              >
                <p>{result.urgency.explanation}</p>
                {result.urgency.emergency_numbers ? (
                  <p className="mt-2 text-sm font-medium">
                    Emergency number: {result.urgency.emergency_numbers.primary}
                    {result.urgency.emergency_numbers.ambulance ? ` · Ambulance: ${result.urgency.emergency_numbers.ambulance}` : ""}
                  </p>
                ) : null}
              </Alert>

              <Card>
                <CardHeader>
                  <CardTitle>Recommended next steps</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <ul className="space-y-1.5 text-sm">
                    {result.urgency.next_steps.map((step) => (
                      <li key={step} className="flex gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-primary" /> {step}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              {result.red_flags.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-warning">Warning signs we detected</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-1.5">
                      {result.red_flags.map((flag) => (
                        <Badge key={flag} tone="warning">
                          <AlertTriangle className="h-3 w-3" /> {flag}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              {result.matched_symptoms.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>About the symptoms you selected</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {result.matched_symptoms.map((symptom) => (
                      <div key={symptom.id} className="rounded-md border border-border p-3">
                        <p className="text-sm font-medium">{symptom.name}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{symptom.description}</p>
                        {symptom.common_causes.length > 0 ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">Common broader causes:</span>{" "}
                            {symptom.common_causes.join(", ")}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ) : null}

              {result.possible_categories.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Body systems that can be involved</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {result.possible_categories.map((category) => (
                        <li key={category}>{category}</li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}

              {result.self_care.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>General self-care information</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {result.self_care.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}

              <Card>
                <CardHeader>
                  <CardTitle>When to seek medical care</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                    {result.when_to_seek_care.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <p className="rounded-md border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                {result.disclaimer}
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
