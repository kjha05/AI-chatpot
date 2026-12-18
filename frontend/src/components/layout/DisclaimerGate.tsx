import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { authApi } from "@/services/auth";

export function DisclaimerGate() {
  const { user, setUser } = useAuth();
  const { t } = useLanguage();
  const [accepted, setAccepted] = useState(false);

  const acknowledge = useMutation({
    mutationFn: () => authApi.acceptDisclaimer(),
    onSuccess: (updated) => setUser(updated),
  });

  const open = Boolean(user && user.profile && !user.profile.health_disclaimer_acknowledged);

  return (
    <Dialog
      open={open}
      onOpenChange={() => undefined}
      hideClose
      title={t("disclaimer.title")}
      description="MediGuard AI is an informational platform, not a medical service."
      footer={
        <Button onClick={() => acknowledge.mutate()} disabled={!accepted} loading={acknowledge.isPending}>
          {t("disclaimer.accept")}
        </Button>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3 rounded-md border border-primary/20 bg-primary-soft/60 p-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 flex-none text-primary" />
          <p className="leading-relaxed">{t("disclaimer.body")}</p>
        </div>
        <ul className="space-y-2 text-muted-foreground">
          <li>• Answers are general health information for education, not diagnosis or treatment.</li>
          <li>• MediGuard AI never prescribes medicines or dosages and cannot assess your personal results.</li>
          <li>• Always consult a qualified healthcare professional for personal medical decisions.</li>
          <li>• In an emergency, contact your local emergency number immediately.</li>
          <li>• Uploaded documents are private to your account, and OCR results may contain errors.</li>
        </ul>
        <Checkbox
          checked={accepted}
          onChange={setAccepted}
          label="I understand that MediGuard AI does not provide medical advice, diagnosis or treatment."
        />
        {acknowledge.isError ? (
          <p className="text-xs font-medium text-destructive">
            We could not save your acknowledgement. Please try again.
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
