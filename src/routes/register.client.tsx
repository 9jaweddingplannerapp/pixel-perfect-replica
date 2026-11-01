import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, CheckEmail, PENDING_KEY } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/vendor-filters";
import { NG_STATES } from "@/lib/ng";

export const Route = createFileRoute("/register/client")({
  head: () => ({
    meta: [
      { title: "Join as a Client — 9Ja Wedding Planner" },
      { name: "description", content: "Create your account and start planning your Nigerian wedding." },
      { property: "og:title", content: "Join as a Client" },
      { property: "og:description", content: "Start planning your wedding today." },
    ],
  }),
  component: ClientRegister,
});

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

function ClientRegister() {
  const p = usePendingEmail();
  const [f, setF] = useState({ full_name: "", email: "", phone: "", password: "", confirm: "", city: "", state: "Lagos" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password.length < 8) return toast.error("Password must be at least 8 characters.");
    if (f.password !== f.confirm) return toast.error("Passwords do not match.");
    if (!/^\+?[0-9\s-]{7,15}$/.test(f.phone)) return toast.error("Enter a valid phone number.");
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: {
        emailRedirectTo: window.location.origin + "/login",
        data: { role: "client", full_name: f.full_name, phone: f.phone, city: f.city, state: f.state },
      },
    });
    setBusy(false);
    if (error) return toast.error(friendlySignupError(error.message));
    if (data.user && data.user.identities?.length === 0) return toast.error("An account with this email already exists. Try signing in instead.");
    p.set(f.email.trim());
  }

  if (p.pending) return <AuthShell title="Almost there"><CheckEmail email={p.pending} onReset={p.clear} /></AuthShell>;

  return (
    <AuthShell title="Join as a Client" subtitle="Start planning your wedding.">
      <form onSubmit={submit} className="space-y-3">
        <div><Label>Full name</Label><Input value={f.full_name} onChange={set("full_name")} required /></div>
        <div><Label>Email address</Label><Input type="email" value={f.email} onChange={set("email")} required /></div>
        <div><Label>Phone number</Label><Input type="tel" value={f.phone} onChange={set("phone")} placeholder="0803 000 0000" required /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>City</Label><Input value={f.city} onChange={set("city")} required /></div>
          <div><Label>State</Label><select className={selectClass} value={f.state} onChange={set("state")}>{NG_STATES.map((s) => <option key={s}>{s}</option>)}</select></div>
        </div>
        <div><Label>Password</Label><Input type="password" value={f.password} onChange={set("password")} required minLength={8} /></div>
        <div><Label>Confirm password</Label><Input type="password" value={f.confirm} onChange={set("confirm")} required /></div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating account…" : "Create account"}</Button>
      </form>
      <p className="mt-4 text-center text-sm">Already registered? <Link to="/login" className="text-primary underline">Sign in</Link></p>
    </AuthShell>
  );
}
