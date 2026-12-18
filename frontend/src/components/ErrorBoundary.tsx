import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  reference: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, reference: null };

  static getDerivedStateFromError(): State {
    return { hasError: true, reference: Math.random().toString(36).slice(2, 10).toUpperCase() };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Log the technical error only — never render chat or document content here.
    console.error("Render error", error.name, error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
          <div className="w-full max-w-md space-y-4 rounded-lg border border-border bg-card p-6 shadow-card">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold">This page could not be displayed</h1>
              <p className="text-sm text-muted-foreground">
                An unexpected error occurred in the interface. Reloading usually fixes it. Your stored
                conversations and documents are not affected.
              </p>
            </div>
            {this.state.reference ? (
              <p className="text-xs text-muted-foreground">
                Reference: <span className="font-mono">{this.state.reference}</span>
              </p>
            ) : null}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              >
                Reload page
              </button>
              <a href="/app" className="rounded-md border border-border px-4 py-2 text-sm font-medium">
                Go to dashboard
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
