import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Mail, ShieldCheck, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { niceDate } from "@/lib/ng";
import {
  expiresInLabel,
  invitationIsLive,
  inviteUrl,
  readAccountLookup,
  readCreateInvite,
} from "@/lib/admin-invitations";
import { sendAdminInviteEmail } from "@/lib/admin-invite.functions";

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

type InviteRow = {
  id: string;
  email: string;
  status: string;
  invite_token: string;
  invited_by: string;
  inviter_name: string;
  invited_at: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
  accepted_email: string;
};

/**
 * The admin team. Promoting an existing account and inviting a new one both go through
 * definer functions (`0029` / `0032`), so the browser never writes `user_roles` or
 * `admin_invitations` — a non-admin gets an exception from the database, not a hidden button.
 *
 * The invitation path exists because an email that has never signed up cannot be promoted:
 * the desk creates the single-use row, mails the setup link, and keeps the pending row here
 * so it can be resent, copied by hand or revoked.
 */
function AdminsDesk() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteFor, setInviteFor] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);

  const team = useQuery({
    queryKey: ["admin-team"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_admins");
      if (error) throw error;
      return (data ?? []) as AdminRow[];
    },
  });

  const invites = useQuery({
    queryKey: ["admin-invitations"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_invitations");
      if (error) throw error;
      return (data ?? []) as InviteRow[];
    },
  });

  const pending = invites.data?.filter((row) => invitationIsLive(row.status, row.expires_at)) ?? [];

  async function copy(text: string, note: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(note);
    } catch {
      toast.error("Could not copy automatically — select the link and copy it.");
    }
  }

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    if (!address) return toast.error("Enter the email address of the account to promote or invite.");
    setBusy(true);

    // Ask the database explicitly whether the address has an account (`0033`). The desk used
    // to infer it from the English text of the grant function's exception, so a reworded
    // error silently turned the invitation offer off.
    const { data: lookupRaw, error: lookupError } = await supabase.rpc("admin_account_lookup", { _email: address });
    if (lookupError) {
      setBusy(false);
      return toast.error(lookupError.message);
    }
    const lookup = readAccountLookup(lookupRaw);
    if (!lookup.ok) {
      setBusy(false);
      return toast.error(lookup.error);
    }
    if (!lookup.exists) {
      setBusy(false);
      setInviteFor(lookup.email || address);
      return;
    }
    if (lookup.isAdmin) {
      setBusy(false);
      return toast.info(`${lookup.email || address} is already a system administrator.`);
    }

    const { error } = await supabase.rpc("admin_grant_admin_role", { _email: address });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${address} is now a system administrator`);
    setEmail("");
    setInviteFor(null);
    setLink(null);
    qc.invalidateQueries({ queryKey: ["admin-team"] });
  }

  async function invite(address: string) {
    setBusy(true);
    setLink(null);
    const { data, error } = await supabase.rpc("admin_create_invitation", { _email: address });
    if (error) {
      setBusy(false);
      return toast.error(error.message);
    }
    const created = readCreateInvite(data);
    if (!created.ok) {
      setBusy(false);
      return toast.error(created.error);
    }

    const url = inviteUrl(created.token, window.location.origin);
    setLink({ email: created.email || address, url });
    setEmail("");
    setInviteFor(null);
    qc.invalidateQueries({ queryKey: ["admin-invitations"] });

    const delivery = await sendAdminInviteEmail({ data: { id: created.id } });
    setBusy(false);
    if (delivery.url) setLink({ email: created.email || address, url: delivery.url });
    if (delivery.ok) return toast.success(delivery.message);
    if (!delivery.configured) {
      return toast.warning("Invitation created. Email delivery is not configured — copy the setup link and send it.");
    }
    toast.error(delivery.message);
  }

  async function resend(row: InviteRow) {
    setSending(row.id);
    const delivery = await sendAdminInviteEmail({ data: { id: row.id } });
    setSending(null);
    if (delivery.url) setLink({ email: row.email, url: delivery.url });
    if (delivery.ok) return toast.success(delivery.message);
    if (!delivery.configured) {
      return toast.warning("Email delivery is not configured — copy the setup link instead.");
    }
    toast.error(delivery.message);
  }

  async function revokeAdmin(row: AdminRow) {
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

  async function revokeInvite(row: InviteRow) {
    if (!confirm(`Revoke the invitation for ${row.email}? The link stops working immediately.`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("admin_revoke_invitation", { _id: row.id });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Invitation for ${row.email} revoked`);
    qc.invalidateQueries({ queryKey: ["admin-invitations"] });
  }

  return (
    <AdminPage
      title="Administrators"
      subtitle="Who can moderate vendors, record payments and edit the platform. An existing account is promoted by email; an email with no account gets a single-use setup link instead. The database refuses to let an administrator revoke their own access."
    >
      <form onSubmit={grant} className="rounded-2xl border border-gold/40 bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <UserPlus className="h-4 w-4 text-gold" /> Add an administrator
        </h2>
        <p className="text-xs text-muted-foreground">
          Enter the email they will administer with. If an account already uses it, access is granted immediately;
          otherwise we offer an official invitation so they can set their own password.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Label>Account email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </div>
          <Button type="submit" disabled={busy}>{busy ? "Working…" : "Grant admin access"}</Button>
        </div>

        {inviteFor && (
          <div className="mt-3 rounded-xl border border-gold/50 bg-gold/10 p-4">
            <p className="text-sm font-medium">
              No account uses {inviteFor}. Send an official invitation link for them to set up their password and join
              the admin team?
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              The link is single-use, tied to that email address and expires after 7 days. Email delivery needs
              <code className="mx-1 rounded bg-secondary px-1">RESEND_API_KEY</code>; without it you can still copy the
              link and send it yourself.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => invite(inviteFor)} disabled={busy}>
                <Mail className="mr-1.5 h-4 w-4" /> Send invitation email
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setInviteFor(null)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {link && (
          <div className="mt-3 rounded-xl border border-border bg-secondary/40 p-4">
            <p className="text-sm font-medium">Invitation link for {link.email}</p>
            <p className="text-xs text-muted-foreground">
              Works once, only for this address, and expires in 7 days. Keep it out of public channels.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} className="min-w-56 flex-1 text-xs" />
              <Button type="button" size="sm" variant="outline" onClick={() => copy(link.url, "Setup link copied")}>
                <Copy className="mr-1.5 h-4 w-4" /> Copy link
              </Button>
            </div>
          </div>
        )}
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
                onClick={() => revokeAdmin(row)}
              >
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-5 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Mail className="h-4 w-4 text-gold" /> Pending invitations
        </h2>
        <p className="text-xs text-muted-foreground">
          {pending.length === 0
            ? "No setup links are waiting to be claimed. Accepted and revoked links stay listed below as the audit trail."
            : `${pending.length} setup link${pending.length === 1 ? "" : "s"} waiting. Resend the email, copy the link for WhatsApp, or revoke it so it cannot be claimed.`}
        </p>
        {invites.isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
        {invites.error && <p className="mt-3 text-sm text-destructive">Could not load invitations.</p>}
        {invites.data?.length === 0 && (
          <p className="mt-3 text-sm text-muted-foreground">No administrator has been invited yet.</p>
        )}
        <ul className="mt-3 divide-y divide-border">
          {invites.data?.map((row) => {
            const live = invitationIsLive(row.status, row.expires_at);
            return (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 truncate text-sm font-medium">
                    {row.email}
                    <StatusPill status={row.status} live={live} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.status === "pending" &&
                      `${expiresInLabel(row.expires_at)} · invited ${niceDate(row.invited_at)} by ${row.inviter_name || "an administrator"}`}
                    {row.status === "accepted" &&
                      `Accepted${row.accepted_at ? ` ${niceDate(row.accepted_at)}` : ""}${row.accepted_email ? ` by ${row.accepted_email}` : ""} · invited by ${row.inviter_name || "an administrator"}`}
                    {row.status === "revoked" &&
                      `Revoked · invited ${niceDate(row.invited_at)} by ${row.inviter_name || "an administrator"}`}
                    {row.status === "expired" &&
                      `Expired ${niceDate(row.expires_at)} · invited by ${row.inviter_name || "an administrator"}`}
                  </p>
                </div>
                {row.status === "pending" && (
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" disabled={sending === row.id} onClick={() => resend(row)}>
                      {sending === row.id ? "Sending…" : "Resend email"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copy(inviteUrl(row.invite_token, window.location.origin), "Setup link copied")}
                    >
                      Copy link
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => revokeInvite(row)}>
                      Revoke
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </AdminPage>
  );
}

function StatusPill({ status, live }: { status: string; live: boolean }) {
  if (status === "accepted") {
    return (
      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
        Accepted
      </span>
    );
  }
  if (status === "revoked" || status === "expired" || !live) {
    return (
      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {status === "pending" ? "Expired" : status}
      </span>
    );
  }
  return (
    <span className="rounded-full bg-gold/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-foreground">
      Pending
    </span>
  );
}
