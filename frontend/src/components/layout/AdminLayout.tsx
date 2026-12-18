import { Suspense } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { PageHeader } from "@/components/PageHeader";
import { RouteFallback } from "@/components/layout/guards";
import { cn } from "@/lib/utils";

const tabs = [
  { to: "/app/admin", label: "Overview", end: true },
  { to: "/app/admin/users", label: "Users" },
  { to: "/app/admin/diseases", label: "Disease library" },
  { to: "/app/admin/knowledge", label: "Knowledge base" },
  { to: "/app/admin/feedback", label: "Feedback" },
  { to: "/app/admin/monitoring", label: "Monitoring" },
];

export function AdminLayout() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Administration"
        description="Manage content, review the knowledge base, monitor system health and respond to feedback. Private user documents and conversations are never exposed here."
      />
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 no-scrollbar">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                "whitespace-nowrap rounded-md border px-3 py-1.5 text-sm font-medium transition",
                isActive ? "border-primary bg-primary-soft text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground",
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </div>
  );
}
