import { Link } from "react-router-dom";
import { Brand } from "@/components/Brand";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-center">
      <Brand />
      <div className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary">404</p>
        <h1 className="text-2xl font-semibold tracking-tight">We could not find that page</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          The link may be outdated, or the page may have moved. You can return to the home page or open
          your health workspace.
        </p>
      </div>
      <div className="flex gap-2">
        <Link to="/" className={buttonVariants({ variant: "outline" })}>
          Home
        </Link>
        <Link to="/app" className={buttonVariants()}>
          Open dashboard
        </Link>
      </div>
    </div>
  );
}
