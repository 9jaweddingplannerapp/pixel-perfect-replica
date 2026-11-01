import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [{ title: "Reset password — 9Ja Wedding Planner" }, { name: "description", content: "Reset your account password." }, { property: "og:title", content: "Reset password" }, { property: "og:description", content: "Reset your account password." }] }),
  component: Forgot,
});

function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/reset-password" });
    setBusy(false);
    if (error) toast.error(error.message);
    else setSent(true);
  }
  return (
    <AuthShell title="Forgot your password?" subtitle="We'll email you a reset link.">
      {sent ? <p className="text-sm">If an account exists for <strong>{email}</strong>, a reset link is on its way.</p> : (
        <form onSubmit={submit} className="space-y-3">
          <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <Button type="submit" className="w-full" disabled={busy}>Send reset link</Button>
        </form>
      )}
      <Link to="/login" className="mt-4 block text-center text-sm text-primary underline">Back to sign in</Link>
    </AuthShell>
  );
}
