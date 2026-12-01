import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, PENDING_KEY } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { landingPath } from "@/lib/workspaces";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const redirect = typeof search.redirect === "string" ? search.redirect : "";
    return { redirect: redirect.startsWith("/") && !redirect.startsWith("//") ? redirect : undefined };
  },
  head: () => ({
    meta: [
      { title: "Login — 9Ja Wedding Planner" },
      { name: "description", content: "Sign in to manage your wedding plans or vendor business." },
      { property: "og:title", content: "Login — 9Ja Wedding Planner" },
      { property: "og:description", content: "Sign in to your account." },
    ],
  }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const { user, roles, defaultWorkspace, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      localStorage.removeItem(PENDING_KEY);
      // Handover links send people here first; return them to the plan they were invited to.
      if (redirect) window.location.replace(redirect);
      else navigate({ to: landingPath(roles, defaultWorkspace), replace: true });
    }
  }, [user, roles, defaultWorkspace, loading, navigate, redirect]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      if (error.message.toLowerCase().includes("not confirmed")) toast.error("Please confirm your email first. Check your inbox.");
      else if (error.message.toLowerCase().includes("invalid")) toast.error("Email or password is incorrect.");
      else toast.error(error.message);
    }
  }

  async function google() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/login" },
    });
    // A successful call navigates away to Google; only failures return here.
    if (error) toast.error("Google sign-in failed. Please try again.");
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue planning.">
      <form onSubmit={submit} className="space-y-4">
        <div><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div><Label htmlFor="pw">Password</Label><Input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <Button variant="outline" className="mt-3 w-full" onClick={google}>Continue with Google</Button>
      <div className="mt-5 flex justify-between text-sm">
        <Link to="/forgot-password" className="text-primary underline">Forgot password?</Link>
        <Link to="/register" className="text-primary underline">Create account</Link>
      </div>
    </AuthShell>
  );
}
