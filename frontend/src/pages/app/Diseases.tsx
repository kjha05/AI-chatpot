import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, CalendarCheck, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { Badge, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { cn, formatDate } from "@/lib/utils";
import { diseasesApi } from "@/services/health";

export default function Diseases() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const categories = useQuery({ queryKey: ["disease-categories"], queryFn: () => diseasesApi.categories() });
  const diseases = useQuery({
    queryKey: ["diseases", { q: search, category, page }],
    queryFn: () => diseasesApi.list({ q: search || undefined, category: category ?? undefined, page, page_size: 12 }),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Disease Information Library"
        description="Curated, editorially reviewed overviews of common conditions. Content is general education, not a diagnosis, and references are listed on every page."
      />

      <div className="flex flex-col gap-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search conditions, symptoms or categories"
            className="pl-9"
            aria-label="Search disease library"
          />
        </div>
        <div className="-mx-1 flex flex-wrap gap-1.5 px-1">
          <button
            type="button"
            onClick={() => {
              setCategory(null);
              setPage(1);
            }}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition",
              category === null ? "border-primary bg-primary-soft text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            All categories
          </button>
          {categories.data?.map((item) => (
            <button
              key={item.category}
              type="button"
              onClick={() => {
                setCategory(item.category === category ? null : item.category);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                category === item.category
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {item.category} <span className="opacity-60">({item.count})</span>
            </button>
          ))}
        </div>
      </div>

      {diseases.isError ? (
        <InlineError message="The disease library could not be loaded." onRetry={() => diseases.refetch()} />
      ) : diseases.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-40" />
          ))}
        </div>
      ) : diseases.data && diseases.data.items.length > 0 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {diseases.data.items.map((disease) => (
              <Link key={disease.id} to={`/app/diseases/${disease.slug}`} className="group">
                <Card className="h-full transition group-hover:border-primary/30 group-hover:shadow-elevated">
                  <CardContent className="flex h-full flex-col gap-2 pt-5">
                    <Badge tone="muted" className="w-fit">{disease.category}</Badge>
                    <h2 className="text-base font-semibold leading-snug">{disease.name}</h2>
                    <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">{disease.summary}</p>
                    <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CalendarCheck className="h-3.5 w-3.5" /> Reviewed {formatDate(disease.last_reviewed_at)}
                      </span>
                      <span className="flex items-center gap-1 font-medium text-primary opacity-0 transition group-hover:opacity-100">
                        Read <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
          {diseases.data.pages > 1 ? (
            <div className="flex items-center justify-between text-sm">
              <p className="text-muted-foreground">
                Page {diseases.data.page} of {diseases.data.pages} · {diseases.data.total} entries
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= diseases.data.pages} onClick={() => setPage((value) => value + 1)}>
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={<BookOpen className="h-8 w-8" />}
          title="No conditions match your search"
          description="Try a broader term, or clear the category filter."
          action={
            <Button variant="outline" onClick={() => { setSearch(""); setCategory(null); }}>
              Clear filters
            </Button>
          }
        />
      )}
    </div>
  );
}
