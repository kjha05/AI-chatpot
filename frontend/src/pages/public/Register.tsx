import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { languageOptions } from "@/i18n/translations";
import { ApiError } from "@/lib/api";

const schema = z
  .object({
    full_name: z.string().min(2, "Enter your full name").max(120),
    email: z.string().min(1, "Enter your email address").email("Enter a valid email address"),
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(128)
      .regex(/[A-Za-z]/, "Include at least one letter")
      .regex(/\d/, "Include at least one number"),
    confirm: z.string(),
    language: z.enum(["en", "hi", "mr"]),
  })
  .refine((values) => values.password === values.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

type FormValues = z.infer<typeof schema>;

export default function Register() {
  const { register: createAccount } = useAuth();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: "", email: "", password: "", confirm: "", language },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    setFieldErrors({});
    try {
      await createAccount({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
        language: values.language,
      });
      navigate("/app", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setFieldErrors({ email: "An account with this email already exists." });
      } else if (err instanceof ApiError && err.details.length) {
        setFieldErrors(Object.fromEntries(err.details.map((detail) => [detail.field, detail.message])));
      } else {
        setError(err instanceof ApiError ? err.message : "We could not create your account. Please try again.");
      }
    }
  });

  return (
    <AuthLayout
      title="Create your account"
      subtitle="A private workspace for health information, documents and conversations."
      footer={
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-primary link-underline">
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Field label="Full name" htmlFor="full_name" error={form.formState.errors.full_name?.message} required>
          <Input id="full_name" autoComplete="name" placeholder="Your name" {...form.register("full_name")} />
        </Field>
        <Field
          label="Email address"
          htmlFor="email"
          error={form.formState.errors.email?.message ?? fieldErrors.email}
          required
        >
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...form.register("email")} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Password"
            htmlFor="password"
            hint="At least 8 characters, with a number."
            error={form.formState.errors.password?.message}
            required
          >
            <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm" error={form.formState.errors.confirm?.message} required>
            <Input id="confirm" type="password" autoComplete="new-password" {...form.register("confirm")} />
          </Field>
        </div>
        <Field label="Preferred language" htmlFor="language" hint="You can change this at any time.">
          <Select id="language" {...form.register("language")}>
            {languageOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.native}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Create account
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          MediGuard AI is an educational health-information platform. It does not provide diagnosis,
          prescriptions or emergency care.
        </p>
      </form>
    </AuthLayout>
  );
}
