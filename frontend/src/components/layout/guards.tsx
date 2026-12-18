import { ShieldX } from "lucide-react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Brand } from "@/components/Brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/feedback";
import { useAuth } from "@/contexts/AuthContext";

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
      <Brand to="/" />
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="h-4 w-4" />
        Loading your workspace…
      </div>
    </div>
  );
}

export function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Spinner className="h-4 w-4" /> Loading…
    </div>
  );
}

export function ProtectedRoute() {
  const { user, loading, sessionError, retrySession } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (sessionError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-3 rounded-lg border border-border bg-card p-6 text-center shadow-card">
          <ShieldX className="mx-auto h-9 w-9 text-muted-foreground" />
          <h1 className="text-lg font-semibold">We could not verify your session</h1>
          <p className="text-sm text-muted-foreground">
            The server is temporarily unavailable. You are still signed in on this device, so nothing was
            cleared. Try again in a moment.
          </p>
          <Button onClick={() => void retrySession()}>Try again</Button>
        </div>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <Outlet />;
}

export function AdminRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3 rounded-lg border border-border bg-card p-6 text-center shadow-card">
          <ShieldX className="mx-auto h-9 w-9 text-muted-foreground" />
          <h1 className="text-lg font-semibold">Administrator access required</h1>
          <p className="text-sm text-muted-foreground">
            Your account does not have permission to open administration tools.
          </p>
          <Link to="/app" className={buttonVariants({ variant: "outline" })}>
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }
  return <Outlet />;
}
