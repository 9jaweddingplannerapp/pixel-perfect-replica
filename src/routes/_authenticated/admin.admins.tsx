import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShieldCheck, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/admin/admins")({
  component: AdminsDesk,
});

type AdminRow = {
  user_id: string;
  email: string;
  full_name: string;
  granted_at: string;
  granted_before_tracking: boolean;
};

/**
 * The admin team. Adding or removing an administrator goes through the `0029` definer
 * functions, so it never needs a SQL migration and never becomes a client write to
 * `user_roles` — a non-admin gets an exception from the database, not a hidden button.
 */
function AdminsDesk() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const team = useQuery({
    queryKey: ["admin-team"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_admins");
      if (error) throw error;
      return (data ?? []) as AdminRow[];
    },
  });

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return toast.error("Enter the email address of the account to promote.");
    setBusy(true);
    const { error } = await supabase.rpc("admin_grant_admin_role", { _email: email.trim() });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${email.trim()} is now a system administrator`);
    setEmail("");
    qc.invalidateQueries({ queryKey: ["admin-team"] });
  }

  async function revoke(row: AdminRow) {
    if (row.user_id === user?.id) {
      return toast.error("You cannot revoke your own admin access.");
    }
    if (!confirm(`Remove administrator access from ${row.email || row.full_name || "this account"}? They keep their normal couple or vendor account.`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("admin_revoke_admin_role", { _user_id: row.user_id });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Administrator access revoked");
    qc.invalidateQueries({ queryKey: ["admin-team"] });
  }

  return (
    <AdminPage
      title="Administrators"
      subtitle="Who can moderate vendors, record payments and edit the platform. Access is granted by the account's email, and the database refuses to let an administrator revoke their own."
    >
      <form onSubmit={grant} className="rounded-2xl border border-gold/40 bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <UserPlus className="h-4 w-4 text-gold" /> Add an administrator
        </h2>
        <p className="text-xs text-muted-foreground">
          The account must already exist — ask the person to sign up, then promote the email they used. No SQL or migration is needed.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Label>Account email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </div>
          <Button type="submit" disabled={busy}>{busy ? "Working…" : "Grant admin access"}</Button>
        </div>
      </form>

      <section className="mt-5 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-4 w-4 text-gold" /> Admin team
        </h2>
        <p className="text-xs text-muted-foreground">
          {team.data?.length ?? 0} account{team.data?.length === 1 ? "" : "s"} with full platform access. Grants made before
          role tracking began say so, instead of showing the date the column was added.
        </p>
        {team.isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
        {team.error && <p className="mt-3 text-sm text-destructive">Could not load the admin team.</p>}
        <ul className="mt-3 divide-y divide-border">
          {team.data?.map((row) => (
            <li key={row.user_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 truncate text-sm font-medium">
                  {row.email || "No email on file"}
                  {row.user_id === user?.id && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-semibold uppercase">You</span>}
                  {row.granted_before_tracking && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Before tracking
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {row.full_name || "Unnamed profile"} ·{" "}
                  {row.granted_before_tracking
                    ? "granted before role tracking — exact date not recorded"
                    : `granted ${niceDate(row.granted_at)}`}
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={busy || row.user_id === user?.id}
                onClick={() => revoke(row)}
              >
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </AdminPage>
  );
}
