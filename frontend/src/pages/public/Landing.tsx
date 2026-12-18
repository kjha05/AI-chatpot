import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  Globe2,
  HeartPulse,
  Languages,
  Lock,
  MessagesSquare,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/feedback";
import { buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

const features = [
  {
    icon: MessagesSquare,
    title: "AI health assistant",
    body: "Ask a question in plain language and get a structured, source-grounded explanation with clear next steps.",
  },
  {
    icon: Stethoscope,
    title: "Symptom guidance",
    body: "Describe what you are feeling and understand whether your symptoms need emergency, urgent or routine care.",
  },
  {
    icon: BookOpen,
    title: "Disease library",
    body: "Curated overviews of common conditions with symptoms, risk factors, prevention and reviewed references.",
  },
  {
    icon: FileText,
    title: "Document explanation",
    body: "Upload a lab report and read the extracted text, with general explanations of medical terms and measurements.",
  },
  {
    icon: Languages,
    title: "English, हिन्दी, मराठी",
    body: "Switch the interface and assistant language without changing the meaning of medical terminology.",
  },
  {
    icon: Lock,
    title: "Private by design",
    body: "Your documents and conversations belong to your account only, with export and deletion built in.",
  },
];

const steps = [
  { title: "Create a private account", body: "Sign up with your email. Your health information stays tied to your account alone." },
  { title: "Ask or search", body: "Ask the assistant, explore the disease library, or check symptoms against explicit safety rules." },
  { title: "Upload a report", body: "We extract the text locally and explain measurements in general terms — never as a diagnosis." },
  { title: "Decide with your clinician", body: "Take clear information, sources and questions to a qualified healthcare professional." },
];

export default function Landing() {
  const { user } = useAuth();

  return (
    <div>
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-primary-soft/50 via-background to-background">
        <div className="container grid items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div className="space-y-7 animate-fade-in">
            <Badge tone="primary" className="px-3 py-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Safety-first health information
            </Badge>
            <div className="space-y-4">
              <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-5xl">
                Health information that is
                <span className="text-primary"> clear, careful and sourced</span>.
              </h1>
              <p className="max-w-xl text-[1.05rem] leading-relaxed text-muted-foreground">
                MediGuard AI helps you understand symptoms, conditions, medical terms and your own reports —
                with an assistant that knows its limits, cites curated references and tells you exactly when to
                see a doctor.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link to={user ? "/app" : "/register"} className={buttonVariants({ size: "lg" })}>
                {user ? "Open your dashboard" : "Start using MediGuard"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#features" className={buttonVariants({ variant: "outline", size: "lg" })}>
                Explore features
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5"><Globe2 className="h-4 w-4 text-primary" /> Multilingual</span>
              <span className="flex items-center gap-1.5"><Search className="h-4 w-4 text-primary" /> Retrieval-grounded</span>
              <span className="flex items-center gap-1.5"><HeartPulse className="h-4 w-4 text-primary" /> Emergency-aware</span>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 -z-10 rounded-3xl bg-primary/5 blur-2xl" aria-hidden />
            <div className="surface overflow-hidden shadow-elevated">
              <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  MediGuard Assistant
                </div>
                <Badge tone="success">Sources attached</Badge>
              </div>
              <div className="space-y-4 p-4 text-sm">
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-primary-foreground">
                  I keep getting dizzy when I stand up quickly. Is that something to worry about?
                </div>
                <div className="max-w-[92%] space-y-3 rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3">
                  <p className="font-semibold">Understanding your concern</p>
                  <p className="text-muted-foreground">
                    Dizziness on standing can be related to blood pressure, hydration or other causes. This
                    cannot be assessed online.
                  </p>
                  <div className="space-y-1.5">
                    <p className="font-semibold">Recommended next steps</p>
                    <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                      <li>Stand up slowly and sit down if you feel faint</li>
                      <li>Keep fluids up and note how often it happens</li>
                      <li>Book an assessment with a clinician</li>
                    </ul>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">WHO · Headache disorders</span>
                    <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">NHS · Dizziness</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 flex-none text-warning" />
                  Educational information only — not a diagnosis or prescription.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="border-b border-border bg-card">
        <div className="container flex flex-col gap-2 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            MediGuard AI never diagnoses conditions, prescribes medicines or replaces a doctor.
          </p>
          <p>Emergency? Call your local emergency number immediately.</p>
        </div>
      </div>

      <section id="features" className="scroll-mt-20 py-16 lg:py-20">
        <div className="container space-y-10">
          <div className="max-w-2xl space-y-3">
            <p className="eyebrow">What you can do</p>
            <h2 className="text-3xl font-semibold tracking-tight">A calm starting point for health questions</h2>
            <p className="text-muted-foreground">
              Six connected tools, each designed to inform rather than reassure you falsely.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.title} className="surface p-5 transition hover:border-primary/30 hover:shadow-elevated">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mb-1.5 font-semibold">{feature.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 border-y border-border bg-card py-16 lg:py-20">
        <div className="container grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-3">
            <p className="eyebrow">How it works</p>
            <h2 className="text-3xl font-semibold tracking-tight">Four steps, no guesswork</h2>
            <p className="text-muted-foreground">
              The assistant retrieves approved reference material before answering, attaches the sources it
              used, and runs every response through explicit medical-safety checks.
            </p>
            <div className="rounded-md border border-border bg-background p-4 text-sm text-muted-foreground">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <BookOpen className="h-4 w-4 text-primary" /> Curated, not scraped
              </p>
              <p className="mt-1.5 leading-relaxed">
                Reference content comes from WHO, CDC, NHS and national health programmes, and is reviewed
                inside the administration panel before it is used for retrieval.
              </p>
            </div>
          </div>
          <ol className="space-y-3">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4 rounded-lg border border-border bg-background p-4">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
                  {index + 1}
                </span>
                <div>
                  <p className="font-medium">{step.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="safety" className="scroll-mt-20 py-16 lg:py-20">
        <div className="container space-y-8">
          <div className="max-w-2xl space-y-3">
            <p className="eyebrow">Safety approach</p>
            <h2 className="text-3xl font-semibold tracking-tight">Built to know when to stop</h2>
            <p className="text-muted-foreground">
              Emergency detection does not depend on the language model. Explicit rules in English, Hindi and
              Marathi run before any answer is generated.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="surface p-5">
              <h3 className="mb-3 flex items-center gap-2 font-semibold text-success">
                <CheckCircle2 className="h-5 w-5" /> What MediGuard does
              </h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[
                  "Explains general health information in plain language",
                  "Attaches the curated sources used for an answer",
                  "Flags emergency warning signs and shows local emergency numbers",
                  "Describes when professional assessment is needed",
                  "Says clearly when it cannot verify something",
                ].map((item) => (
                  <li key={item} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-success/70" />{item}</li>
                ))}
              </ul>
            </div>
            <div className="surface p-5">
              <h3 className="mb-3 flex items-center gap-2 font-semibold text-destructive">
                <XCircle className="h-5 w-5" /> What it never does
              </h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {[
                  "Claim that you have a particular disease",
                  "Prescribe medicines or recommend dosages",
                  "Tell you to stop a prescribed medication",
                  "Offer false reassurance or invent references",
                  "Present guesses as confirmed medical facts",
                ].map((item) => (
                  <li key={item} className="flex gap-2"><XCircle className="mt-0.5 h-4 w-4 flex-none text-destructive/70" />{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section id="privacy" className="scroll-mt-20 border-y border-border bg-card py-16 lg:py-20">
        <div className="container grid gap-10 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            <p className="eyebrow">Privacy and security</p>
            <h2 className="text-3xl font-semibold tracking-tight">Your records are yours</h2>
            <p className="text-muted-foreground">
              Health information is sensitive. MediGuard AI keeps uploads private to your account, encrypts
              passwords with bcrypt, and gives you control over your data.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge tone="outline"><Lock className="h-3 w-3" /> Owner-only document access</Badge>
              <Badge tone="outline">Export your data</Badge>
              <Badge tone="outline">Delete your account</Badge>
            </div>
          </div>
          <div className="grid gap-3">
            {[
              { icon: Lock, title: "Private document storage", body: "Files are stored outside the web root and streamed only to the authenticated owner." },
              { icon: ShieldCheck, title: "Consent before AI use", body: "Documents are not sent to an external AI service. Term explanations are opt-in actions." },
              { icon: FileText, title: "Export and deletion", body: "Download everything stored about your account, or delete it permanently at any time." },
            ].map((item) => (
              <div key={item.title} className="flex gap-3 rounded-lg border border-border bg-background p-4">
                <item.icon className="mt-0.5 h-5 w-5 flex-none text-primary" />
                <div>
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="container">
          <div className="surface flex flex-col items-start justify-between gap-6 p-8 md:flex-row md:items-center">
            <div className="space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight">Start with a question, not a search engine</h2>
              <p className="max-w-xl text-sm text-muted-foreground">
                Create a free account to keep your conversations, documents and health records together —
                in the language you prefer.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link to={user ? "/app/chat" : "/register"} className={buttonVariants({ size: "lg" })}>
                {user ? "Open AI assistant" : "Create free account"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className={buttonVariants({ variant: "outline", size: "lg" })}>
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
