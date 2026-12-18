import { ArrowLeft, Lock, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Brand } from "@/components/Brand";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  backTo = "/",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  backTo?: string;
}) {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-[1fr_0.9fr]">
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-16">
        <div className="mx-auto w-full max-w-md space-y-6">
          <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <div className="space-y-1.5">
            <div className="lg:hidden">
              <Brand />
            </div>
            <h1 className="pt-2 text-2xl font-semibold tracking-tight">{title}</h1>
            {subtitle ? <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p> : null}
          </div>
          {children}
          {footer}
        </div>
      </div>
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-12 text-navy-50 lg:flex">
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, #42c2b8 0, transparent 45%), radial-gradient(circle at 80% 70%, #5486bd 0, transparent 40%)",
          }}
          aria-hidden
        />
        <div className="relative space-y-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
            <Sparkles className="h-5 w-5 text-teal-300" />
          </div>
          <p className="text-2xl font-semibold leading-snug">
            Careful answers,<br /> clear sources,<br /> real limits.
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-navy-100/80">
            MediGuard AI is built around one idea: health information should help you ask better questions,
            not replace the clinician who knows you.
          </p>
        </div>
        <div className="relative space-y-4 text-sm">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 flex-none text-teal-300" />
            <p className="text-navy-100/90">
              Explicit emergency rules run before any AI answer — in English, Hindi and Marathi.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 flex-none text-teal-300" />
            <p className="text-navy-100/90">
              Documents are private to your account, with export and deletion built in.
            </p>
          </div>
          <p className="border-t border-white/10 pt-4 text-xs leading-relaxed text-navy-200/70">
            MediGuard AI provides general health information for education. It is not a diagnosis,
            prescription or substitute for professional medical care.
          </p>
        </div>
      </aside>
    </div>
  );
}
