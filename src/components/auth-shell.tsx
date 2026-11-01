import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "./site-header";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-emerald px-4 py-10">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex justify-center rounded-full bg-background/95 px-4 py-2"><Logo /></div>
        <div className="rounded-3xl bg-card p-6 shadow-elegant md:p-8">
          <h1 className="text-3xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export const PENDING_KEY = "9ja-pending-verification";

export function CheckEmail({ email, onReset }: { email: string; onReset: () => void }) {
  const [busy, setBusy] = useState(false);
  async function resend() {
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: window.location.origin + "/login" } });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Verification email sent again.");
  }
  return (
    <div className="space-y-4 text-center">
      <p className="font-display text-2xl">Check your email</p>
      <p className="text-sm text-muted-foreground">We sent a confirmation link to <strong>{email}</strong>. Open it to activate your account, then sign in. You can safely leave this page — we'll remember where you were.</p>
      <Button variant="outline" onClick={resend} disabled={busy}>{busy ? "Sending…" : "Resend verification email"}</Button>
      <button className="block w-full text-xs text-muted-foreground underline" onClick={onReset}>Use a different email</button>
    </div>
  );
}

export function usePendingEmail() {
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(localStorage.getItem(PENDING_KEY)), []);
  return {
    pending,
    set: (e: string) => { localStorage.setItem(PENDING_KEY, e); setPending(e); },
    clear: () => { localStorage.removeItem(PENDING_KEY); setPending(null); },
  };
}

export function friendlySignupError(msg: string) {
  if (msg.toLowerCase().includes("already")) return "An account with this email already exists. Try signing in instead.";
  if (msg.toLowerCase().includes("password")) return msg;
  return msg;
}

