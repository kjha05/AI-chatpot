import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { authApi } from "@/services/auth";

interface FormValues {
  email: string;
}

export default function ForgotPassword() {
  const [sent, setSent] = useState<{ message: string; devToken: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<FormValues>({ defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const response = await authApi.forgotPassword(values.email.trim());
      setSent({ message: response.message, devToken: response.dev_reset_token });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "We could not start the reset process.");
    }
  });

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the email address on your account and we will create a single-use reset link."
      backTo="/login"
      footer={
        <p className="text-sm text-muted-foreground">
          Remembered it?{" "}
          <Link to="/login" className="font-medium text-primary link-underline">
            Back to sign in
          </Link>
        </p>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <Alert tone="info" title="Check your email">
            {sent.message}
          </Alert>
          {sent.devToken ? (
            <Alert tone="warning" title="Development environment">
              Email delivery is not configured, so the single-use reset token is shown here instead. It
              expires shortly.
              <div className="mt-2 break-all rounded border border-border bg-card p-2 font-mono text-xs">{sent.devToken}</div>
              <Link
                to={`/reset-password?token=${encodeURIComponent(sent.devToken)}`}
                className="mt-2 inline-block font-medium text-primary link-underline"
              >
                Continue to set a new password
              </Link>
            </Alert>
          ) : null}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Field label="Email address" htmlFor="email" required>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register("email", { required: true })} />
          </Field>
          <Button type="submit" className="w-full" loading={formState.isSubmitting}>
            Send reset link
          </Button>
          <p className="text-xs text-muted-foreground">
            For privacy, we show the same confirmation whether or not an account exists for that address.
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
