import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Shield, ShieldOff, UserCheck, UserX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, EmptyState, InlineError, Skeleton } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { ApiError } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { adminApi } from "@/services/admin";
import type { AdminUser } from "@/types";

export default function AdminUsers() {
  const [search, setSearch] = useState("");
  const [roleTarget, setRoleTarget] = useState<AdminUser | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUser | null>(null);
  const queryClient = useQueryClient();

  const users = useQuery({
    queryKey: ["admin-users", search],
    queryFn: () => adminApi.users({ q: search || undefined, page_size: 50 }),
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { role?: "user" | "admin"; is_active?: boolean } }) =>
      adminApi.updateUser(id, payload),
    onSuccess: () => {
      setRoleTarget(null);
      setDeactivateTarget(null);
      toast.success("User updated.");
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update the user."),
  });

  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email" className="pl-9" aria-label="Search users" />
      </div>

      {users.isError ? (
        <InlineError message="Users could not be loaded." onRetry={() => users.refetch()} />
      ) : users.isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : users.data && users.data.items.length > 0 ? (
        <Card>
          <CardContent className="overflow-x-auto pt-5">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">User</th>
                  <th className="pb-2 pr-3 font-medium">Role</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                  <th className="pb-2 pr-3 font-medium">Activity</th>
                  <th className="pb-2 pr-3 font-medium">Joined</th>
                  <th className="pb-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.data.items.map((user) => (
                  <tr key={user.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium">{user.full_name}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={user.role === "admin" ? "primary" : "muted"}>{user.role}</Badge>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={user.is_active ? "success" : "danger"}>{user.is_active ? "active" : "disabled"}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">
                      {user.conversation_count} chats · {user.document_count} docs
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{formatDate(user.created_at)}</td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRoleTarget(user)}
                          aria-label={`Change role for ${user.email}`}
                        >
                          {user.role === "admin" ? <ShieldOff className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
                          {user.role === "admin" ? "Make user" : "Make admin"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className={user.is_active ? "text-destructive hover:bg-destructive/10" : ""}
                          onClick={() => (user.is_active ? setDeactivateTarget(user) : update.mutate({ id: user.id, payload: { is_active: true } }))}
                          aria-label={user.is_active ? `Disable ${user.email}` : `Enable ${user.email}`}
                        >
                          {user.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                          {user.is_active ? "Disable" : "Enable"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : (
        <EmptyState icon={<UserCheck className="h-7 w-7" />} title="No users match your search" />
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Administrators can manage accounts and content. They cannot open a user's documents, conversation
        messages or health records from this panel — those remain private to the account owner.
      </p>

      <Dialog
        open={roleTarget !== null}
        onOpenChange={(open) => !open && setRoleTarget(null)}
        title="Change account role"
        description={`${roleTarget?.email ?? ""} will be ${roleTarget?.role === "admin" ? "changed to a standard user" : "granted administrator access"}.`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRoleTarget(null)}>Cancel</Button>
            <Button
              loading={update.isPending}
              onClick={() =>
                roleTarget &&
                update.mutate({ id: roleTarget.id, payload: { role: roleTarget.role === "admin" ? "user" : "admin" } })
              }
            >
              Update role
            </Button>
          </>
        }
      />

      <Dialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => !open && setDeactivateTarget(null)}
        title="Disable this account?"
        description={`${deactivateTarget?.email ?? ""} will be signed out of all sessions and unable to sign in until re-enabled.`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeactivateTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              loading={update.isPending}
              onClick={() => deactivateTarget && update.mutate({ id: deactivateTarget.id, payload: { is_active: false } })}
            >
              Disable account
            </Button>
          </>
        }
      />
    </div>
  );
}
