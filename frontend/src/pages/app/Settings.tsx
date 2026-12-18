import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, KeyRound, Laptop, LogOut, MessageSquare, Moon, Palette, ShieldCheck, Sun, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Badge, Alert, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/contexts/ThemeContext";
import { languageOptions } from "@/i18n/translations";
import { ApiError, tokenStore } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { authApi } from "@/services/auth";
import { feedbackApi } from "@/services/health";
import type { Language, Theme } from "@/types";

const regions = [
  { value: "IN", label: "India (112 / ambulance 108)" },
  { value: "US", label: "United States (911)" },
  { value: "UK", label: "United Kingdom (999)" },
  { value: "EU", label: "European Union (112)" },
  { value: "DEFAULT", label: "Other — local emergency number" },
];

export default function Settings() {
  const { user, setUser, logout } = useAuth();
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [displayName, setDisplayName] = useState(user?.profile?.display_name ?? "");
  const [region, setRegion] = useState(user?.profile?.region ?? "IN");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [feedbackCategory, setFeedbackCategory] = useState("general");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackRating, setFeedbackRating] = useState("5");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name);
    setDisplayName(user.profile?.display_name ?? "");
    setRegion(user.profile?.region ?? "IN");
  }, [user]);

  const sessions = useQuery({ queryKey: ["sessions"], queryFn: () => authApi.sessions() });

  const saveProfile = useMutation({
    mutationFn: () => authApi.updateProfile({ full_name: fullName.trim(), display_name: displayName.trim() || null, region }),
    onSuccess: (updated) => {
      setUser(updated);
      toast.success("Profile updated.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update your profile."),
  });

  const updatePreference = useMutation({
    mutationFn: (payload: Record<string, unknown>) => authApi.updateProfile(payload),
    onSuccess: (updated) => setUser(updated),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save that preference."),
  });

  const changePassword = useMutation({
    mutationFn: () => authApi.changePassword({ current_password: currentPassword, new_password: newPassword }),
    onSuccess: async () => {
      toast.success("Password changed. Please sign in again.");
      setCurrentPassword("");
      setNewPassword("");
      await logout();
      navigate("/login");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not change your password."),
  });

  const revokeSession = useMutation({
    mutationFn: (id: string) => authApi.revokeSession(id),
    onSuccess: () => {
      toast.success("Session signed out.");
      void queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not end that session."),
  });

  const sendFeedback = useMutation({
    mutationFn: () =>
      feedbackApi.submit({
        category: feedbackCategory,
        message: feedbackMessage.trim(),
        rating: Number(feedbackRating),
      }),
    onSuccess: () => {
      setFeedbackMessage("");
      toast.success("Thank you — your feedback was received.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not send feedback."),
  });

  const deleteAccount = useMutation({
    mutationFn: () => authApi.deleteAccount(deletePassword),
    onSuccess: () => {
      tokenStore.clear();
      setUser(null);
      toast.success("Your account was deleted.");
      navigate("/");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not delete the account."),
  });

  if (!user) return null;

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" description="Manage your profile, privacy controls and account security." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="Full name" htmlFor="settings-name">
              <Input id="settings-name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} />
            </Field>
            <Field label="Display name" htmlFor="settings-display" hint="Optional, used in the interface.">
              <Input id="settings-display" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={120} />
            </Field>
            <Field label="Email address" htmlFor="settings-email" hint="Contact support to change your sign-in email.">
              <Input id="settings-email" value={user.email} readOnly disabled />
            </Field>
            <Field label="Emergency region" htmlFor="settings-region" hint="Controls the emergency numbers shown in alerts.">
              <Select id="settings-region" value={region} onChange={(event) => setRegion(event.target.value)}>
                {regions.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </Select>
            </Field>
            <Button onClick={() => saveProfile.mutate()} loading={saveProfile.isPending} disabled={fullName.trim().length < 2}>
              Save profile
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Palette className="h-4 w-4 text-primary" /> Preferences</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Language</p>
              <div className="flex flex-wrap gap-1.5">
                {languageOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLanguage(option.value as Language)}
                    className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                      language === option.value ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-muted"
                    }`}
                    aria-pressed={language === option.value}
                  >
                    {option.native}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">The assistant also answers in the selected language.</p>
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Appearance</p>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { value: "light", label: "Light", icon: Sun },
                  { value: "dark", label: "Dark", icon: Moon },
                  { value: "system", label: "System", icon: Laptop },
                ] as { value: Theme; label: string; icon: typeof Sun }[]).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setTheme(option.value);
                      updatePreference.mutate({ theme: option.value });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                      theme === option.value ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-muted"
                    }`}
                    aria-pressed={theme === option.value}
                  >
                    <option.icon className="h-4 w-4" /> {option.label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> Privacy and data</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Switch
              checked={user.profile?.chat_history_enabled ?? true}
              onCheckedChange={(checked) => updatePreference.mutate({ chat_history_enabled: checked })}
              label="Save chat history"
              description="Turn off to stop storing new conversation messages in your account."
            />
            <Switch
              checked={user.profile?.document_ai_consent ?? false}
              onCheckedChange={(checked) => updatePreference.mutate({ document_ai_consent: checked })}
              label="Allow AI explanations of document terms"
              description="When enabled you can ask for general explanations of terms. Documents themselves are never uploaded to the AI provider."
            />
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void authApi
                    .exportData()
                    .then(() => toast.success("Your data export has been downloaded."))
                    .catch(() => toast.error("Could not export your data."))
                }
              >
                <Download className="h-4 w-4" /> Export my data
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Export produces a JSON file with your profile, conversations, document metadata, extracted text
              and health records.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" /> Change password</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="Current password" htmlFor="current-password">
              <Input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
            </Field>
            <Field label="New password" htmlFor="new-password" hint="At least 8 characters, including a letter and a number.">
              <Input id="new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
            </Field>
            <Button
              onClick={() => changePassword.mutate()}
              loading={changePassword.isPending}
              disabled={!currentPassword || newPassword.length < 8}
            >
              Update password
            </Button>
            <p className="text-xs text-muted-foreground">Changing your password signs out every other session.</p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Laptop className="h-4 w-4 text-primary" /> Active sessions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sessions.isLoading ? (
              <Skeleton className="h-16" />
            ) : sessions.isError ? (
              <InlineError message="Your sessions could not be loaded." onRetry={() => sessions.refetch()} />
            ) : sessions.data && sessions.data.length > 0 ? (
              sessions.data.map((session) => (
                <div key={session.id} className="flex flex-col gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {session.user_agent?.split(")")[0]?.slice(0, 60) ?? "Unknown device"}
                      {session.current ? <Badge tone="primary">This device</Badge> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Signed in {formatDateTime(session.created_at)} · expires {formatDateTime(session.expires_at)}
                      {session.ip_address ? ` · ${session.ip_address}` : ""}
                    </p>
                  </div>
                  {!session.current ? (
                    <Button variant="outline" size="sm" onClick={() => revokeSession.mutate(session.id)} loading={revokeSession.isPending}>
                      <LogOut className="h-4 w-4" /> Sign out
                    </Button>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No active sessions found.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" /> Feedback</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category" htmlFor="feedback-category">
                <Select id="feedback-category" value={feedbackCategory} onChange={(event) => setFeedbackCategory(event.target.value)}>
                  <option value="general">General</option>
                  <option value="content">Content accuracy</option>
                  <option value="safety">Medical safety concern</option>
                  <option value="bug">Something is broken</option>
                  <option value="feature">Feature request</option>
                </Select>
              </Field>
              <Field label="Rating" htmlFor="feedback-rating">
                <Select id="feedback-rating" value={feedbackRating} onChange={(event) => setFeedbackRating(event.target.value)}>
                  {[5, 4, 3, 2, 1].map((value) => (
                    <option key={value} value={value}>{value} / 5</option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Message" htmlFor="feedback-message" hint="Do not include personal health details you would not want reviewed by the admin team.">
              <Textarea id="feedback-message" value={feedbackMessage} onChange={(event) => setFeedbackMessage(event.target.value)} maxLength={2000} className="min-h-[90px]" />
            </Field>
            <Button onClick={() => sendFeedback.mutate()} loading={sendFeedback.isPending} disabled={feedbackMessage.trim().length < 5}>
              Send feedback
            </Button>
          </CardContent>
        </Card>

        <Card className="border-destructive/30 lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive"><Trash2 className="h-4 w-4" /> Delete account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Alert tone="danger" title="This is permanent">
              Deleting your account removes your profile, conversations, uploaded files, extracted text and health
              records. Export your data first if you want a copy.
            </Alert>
            <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
              Delete my account
            </Button>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete your account permanently"
        description="This action cannot be undone. All documents and conversation history will be destroyed."
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={deletePassword.length < 1 || deleteConfirm !== "DELETE"}
              loading={deleteAccount.isPending}
              onClick={() => deleteAccount.mutate()}
            >
              Delete account
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Your password" htmlFor="delete-password">
            <Input id="delete-password" type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
          </Field>
          <Field label="Type DELETE to confirm" htmlFor="delete-confirm">
            <Input id="delete-confirm" value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} placeholder="DELETE" />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
