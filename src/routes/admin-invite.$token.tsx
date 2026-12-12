import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Mail, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { AuthShell, friendlySignupError } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maskEmail, readInvitePreview } from "@/lib/admin-invitations";

export const Route = createFileRoute("/admin-invite/$token")({
  head: () => ({
    meta: [
      { title: "Administrator invitation — 9Ja Wedding Planner" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminInvitePage,
});

/**
 * The public setup page for an invited administrator (`0032`). The token is the only key: it
 * previews the invited address without exposing ids, and the claim itself is pinned to the
 * signed-in account's email, single-use and expires. If the project requires email
 * confirmation, the account exists after sign-up but the claim waits until the same link is
 * opened again while signed in.
 */
function AdminInvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { user, roles, loading } = useAuth();
  const [f, setF] = useState({ full_name: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);
  const [accountExists, setAccountExists] = useState(false);

  const preview = useQuery({
    queryKey: ["admin-invite", token],
    enabled: token.length > 0,
    queryFn: async () => {
      // The limited wrapper counts the opens per token before it answers (`0036`).
      const { data, error } = await supabase.rpc("admin_invitation_preview_limited", { _token: token });
      if (error) throw error;
      return readInvitePreview(data);
    },
  });

  const invite = preview.data?.ok ? preview.data : null;
  const signedInEmail = (user?.email ?? "").toLowerCase();
  const matches = Boolean(invite && signedInEmail && signedInEmail === invite.email.toLowerCase());

  async function claim() {
    setBusy(true);
    setFailure(null);
    const { error } = await supabase.rpc("accept_admin_invitation", { _token: token });
    setBusy(false);
    if (error) {
      setFailure(error.message);
      return;
    }
    toast.success("You are now a platform administrator.");
    // A full load, not a client navigation, so `useAuth` reads the new role before the guard.
    window.location.assign("/admin");
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!invite) return;
    if (!f.full_name.trim()) return toast.error("Enter your full name.");
    if (f.password.length < 8) return toast.error("Password must be at least 8 characters.");
    if (f.password !== f.confirm) return toast.error("Passwords do not match.");

    setBusy(true);
    setFailure(null);
    const { data, error } = await supabase.auth.signUp({
      email: invite.email,
      password: f.password,
      options: {
        emailRedirectTo: window.location.origin + `/admin-invite/${token}`,
        data: { full_name: f.full_name.trim(), role: "client" },
      },
    });
    if (error) {
      setBusy(false);
      return toast.error(friendlySignupError(error.message));
    }
    if (data.user && data.user.identities?.length === 0) {
      setBusy(false);
      setAccountExists(true);
      return;
    }
    if (!data.session) {
      setBusy(false);
      setConfirmSent(true);
      return;
    }
    await claim();
  }

  if (preview.isLoading) {
    return (
      <AuthShell title="Checking your invitation">
        <p className="text-sm text-muted-foreground">One moment — verifying that this link is still open.</p>
      </AuthShell>
    );
  }

  if (preview.error || !preview.data) {
    return (
      <AuthShell title="We could not check this link">
        <p className="text-sm text-muted-foreground">{preview.error?.message ?? "Try again in a moment."}</p>
      </AuthShell>
    );
  }

  if (!preview.data.ok) {
    return (
      <AuthShell title="This invitation cannot be used">
        <p className="text-sm text-muted-foreground">{preview.data.error}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/login">Sign in</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/contact">Contact the platform team</Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!invite) return null;
  const masked = maskEmail(invite.email);

  if (confirmSent) {
    return (
      <AuthShell title="Check your email">
        <div className="space-y-3 text-sm">
          <p>
            We created your account for <strong>{invite.email}</strong> and sent a confirmation link. Open it, then
            return to this page to activate your administrator access.
          </p>
          <p className="text-muted-foreground">
            The invitation stays open until it expires. If the confirmation link lands on the sign-in page, sign in and
            reopen this invitation link — the claim is tied to your email address.
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link to="/login" search={{ redirect: `/admin-invite/${token}` }}>
              Sign in to finish
            </Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (accountExists) {
    return (
      <AuthShell title="You already have an account">
        <p className="text-sm text-muted-foreground">
          An account already uses <strong>{invite.email}</strong>. Sign in with it and reopen this invitation link to
          activate your administrator role.
        </p>
        <Button asChild className="mt-5 w-full">
          <Link to="/login" search={{ redirect: `/admin-invite/${token}` }}>
            Sign in to activate
          </Link>
        </Button>
      </AuthShell>
    );
  }

  if (loading) {
    return (
      <AuthShell title="Checking your account">
        <p className="text-sm text-muted-foreground">One moment…</p>
      </AuthShell>
    );
  }

  if (failure) {
    return (
      <AuthShell title="This invitation could not be activated">
        <p className="text-sm text-muted-foreground">{failure}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/login" search={{ redirect: `/admin-invite/${token}` }}>
              Sign in
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/contact">Contact the platform team</Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (user) {
    return (
      <AuthShell title={matches ? "Activate your admin access" : "This invitation is for someone else"}>
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-border bg-secondary/50 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Mail className="h-4 w-4 text-gold" /> Invited address
            </p>
            <p className="mt-1 font-medium">{invite.email}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Sent by {invite.inviterName}. The link works once and is tied to this address.
            </p>
          </div>

          {matches ? (
            <>
              <p className="text-muted-foreground">
                You are signed in as <strong>{user.email}</strong>. Activating adds the platform administrator role to
                this account; your couple or vendor workspace stays as it is.
              </p>
              <Button className="w-full" onClick={claim} disabled={busy}>
                {busy ? "Activating…" : "Activate administrator access"}
              </Button>
            </>
          ) : (
            <>
              <p className="text-muted-foreground">
                You are signed in as <strong>{user.email}</strong>, but this invitation is for <strong>{invite.email}</strong>.
                The database refuses to claim it for a different account.
              </p>
              <Button
                variant="outline"
                className="w-full"
                onClick={async () => {
                  await supabase.auth.signOut();
                  toast.success("Signed out. Sign in with the invited address.");
                }}
              >
                Sign out and switch account
              </Button>
            </>
          )}

          {roles.includes("system_admin") && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-gold" /> This account already has administrator access.
            </p>
          )}
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Join the admin team"
      subtitle={`${invite.inviterName} invited ${masked} to help run 9Ja Wedding Planner.`}
    >
      <form onSubmit={createAccount} className="space-y-3">
        <div>
          <Label>Email address</Label>
          <Input value={invite.email} readOnly disabled className="bg-secondary/60" />
          <p className="mt-1 text-xs text-muted-foreground">
            The invitation is pinned to this address, so it cannot be changed here.
          </p>
        </div>
        <div>
          <Label htmlFor="invite-name">Full name</Label>
          <Input
            id="invite-name"
            value={f.full_name}
            onChange={(e) => setF({ ...f, full_name: e.target.value })}
            autoComplete="name"
            required
          />
        </div>
        <div>
          <Label htmlFor="invite-password">Create password</Label>
          <Input
            id="invite-password"
            type="password"
            value={f.password}
            onChange={(e) => setF({ ...f, password: e.target.value })}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>
        <div>
          <Label htmlFor="invite-confirm">Confirm password</Label>
          <Input
            id="invite-confirm"
            type="password"
            value={f.confirm}
            onChange={(e) => setF({ ...f, confirm: e.target.value })}
            autoComplete="new-password"
            required
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          <KeyRound className="mr-2 h-4 w-4" />
          {busy ? "Creating your account…" : "Create account & join admin team"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Already registered with this email?{" "}
          <button
            type="button"
            className="underline"
            onClick={() => navigate({ to: "/login", search: { redirect: `/admin-invite/${token}` } })}
          >
            Sign in instead
          </button>
          .
        </p>
      </form>
    </AuthShell>
  );
}
