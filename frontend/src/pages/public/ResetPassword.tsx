import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { authApi } from "@/services/auth";

interface FormValues {
  password: string;
  confirm: string;
}

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { register, handleSubmit, watch, formState } = useForm<FormValues>({
    defaultValues: { password: "", confirm: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    if (values.password !== values.confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (values.password.length < 8 || !/[A-Za-z]/.test(values.password) || !/\d/.test(values.password)) {
      setError("Use at least 8 characters, including a letter and a number.");
      return;
    }
    try {
      await authApi.resetPassword(token, values.password);
      setDone(true);
      setTimeout(() => navigate("/login"), 1800);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "We could not reset your password.");
    }
  });

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Reset links are single-use and expire after a short time."
      backTo="/login"
      footer={
        <p className="text-sm text-muted-foreground">
          <Link to="/login" className="font-medium text-primary link-underline">
            Back to sign in
          </Link>
        </p>
      }
    >
      {!token ? (
        <Alert tone="danger" title="Missing reset token">
          This page needs a reset link from the forgot-password step.{" "}
          <Link to="/forgot-password" className="font-medium underline">
            Request a new one
          </Link>
          .
        </Alert>
      ) : done ? (
        <Alert tone="success" title="Password updated">
          Your password has been changed and other sessions were signed out. Redirecting to sign in…
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Field label="New password" htmlFor="password" hint="At least 8 characters, with a number." required>
            <Input id="password" type="password" autoComplete="new-password" {...register("password")} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm" required>
            <Input id="confirm" type="password" autoComplete="new-password" {...register("confirm")} />
          </Field>
          <p className="text-xs text-muted-foreground">
            {watch("password").length > 0 ? `${watch("password").length} characters` : "Use a password you do not use elsewhere."}
          </p>
          <Button type="submit" className="w-full" loading={formState.isSubmitting}>
            Set new password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
