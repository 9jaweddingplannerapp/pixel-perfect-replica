import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Store, Ticket } from "lucide-react";
import { WorkspaceActivation } from "@/components/workspace-activation";
import { AccountDataCard } from "@/components/account-data";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/vendor-filters";
import { NG_STATES } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Account settings — 9Ja Wedding Planner" }, { name: "description", content: "Your profile, contact details and account access." }] }),
  component: Settings,
});

function Settings() {
  const { user, isVendor, roles } = useAuth();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const profile = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [form, setForm] = useState({ full_name: "", phone: "", city: "", state: "Lagos" });
  useEffect(() => {
    const p = profile.data;
    if (p) setForm({ full_name: p.full_name ?? "", phone: p.phone ?? "", city: p.city ?? "", state: p.state ?? "Lagos" });
  }, [profile.data]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: form.full_name.trim(),
      phone: form.phone.trim() || null,
      city: form.city.trim() || null,
      state: form.state || null,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Profile saved");
    qc.invalidateQueries({ queryKey: ["profile", user.id] });
  }

  async function resetPassword() {
    if (!user?.email) return;
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return toast.error(error.message);
    toast.success("Password reset email sent");
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  async function setDefaultWorkspace(workspace: "couple" | "vendor") {
    if (!user) return;
    const { error } = await supabase.from("profiles").update({ default_workspace: workspace }).eq("id", user.id);
    if (error) return toast.error(error.message);
    toast.success(workspace === "vendor" ? "Sign-in will land in the vendor studio." : "Sign-in will land in the couple workspace.");
    qc.invalidateQueries({ queryKey: ["profile", user.id] });
  }

  const roleLabels: Record<string, string> = { client: "Couple (Client)", vendor: "Vendor / Planner", system_admin: "Administrator" };
  const landing = profile.data?.default_workspace === "vendor" ? "vendor" : "couple";

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Account</p>
        <h1 className="font-display text-3xl font-semibold">Account settings</h1>
        <p className="text-sm text-muted-foreground">Your name, contact details and how vendors reach you about appointments.</p>
      </div>

      <form onSubmit={save} className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label>Email</Label>
          <Input value={user?.email ?? ""} readOnly disabled />
          <p className="mt-1 text-xs text-muted-foreground">Contact support to change the email on your account.</p>
        </div>
        <div className="sm:col-span-2"><Label>Full name</Label><Input value={form.full_name} onChange={set("full_name")} placeholder="e.g. Tolu Adeyemi" /></div>
        <div><Label>Phone</Label><Input value={form.phone} onChange={set("phone")} placeholder="+234…" /><p className="mt-1 text-xs text-muted-foreground">Not shown publicly; used for booking alerts only.</p></div>
        <div><Label>State</Label><select className={selectClass} value={form.state} onChange={set("state")}>{NG_STATES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="sm:col-span-2"><Label>City</Label><Input value={form.city} onChange={set("city")} placeholder="e.g. Lekki" /></div>
        <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button></div>
      </form>

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-display text-lg">Workspaces & primary role</p>
            <p className="mt-1 text-sm text-muted-foreground">One account, and every workspace it can open.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {roles.length === 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs">Couple (Client)</span>}
            {roles.map((r) => (
              <span key={r} className="rounded-full bg-accent px-2 py-0.5 text-xs">{roleLabels[r] ?? r}</span>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <Label>Land on sign-in</Label>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setDefaultWorkspace("couple")}
              aria-pressed={landing === "couple"}
              className={`rounded-xl border px-3 py-2 text-left text-sm ${landing === "couple" ? "border-primary bg-accent font-semibold" : "border-border"}`}
            >
              Couple workspace
              <span className="block text-xs font-normal text-muted-foreground">Wedding plans, budget, checklist and vendor search.</span>
            </button>
            <button
              type="button"
              onClick={() => setDefaultWorkspace("vendor")}
              disabled={!isVendor}
              aria-pressed={landing === "vendor"}
              className={`rounded-xl border px-3 py-2 text-left text-sm ${landing === "vendor" ? "border-primary bg-accent font-semibold" : "border-border"} ${!isVendor ? "opacity-50" : ""}`}
            >
              Vendor studio
              <span className="block text-xs font-normal text-muted-foreground">
                {isVendor ? "Bookings, calendar, services, payments and profile." : "Activate a business workspace first."}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-4">
          {isVendor ? (
            <Button asChild variant="outline">
              <Link to="/vendor"><Store className="h-4 w-4" /> Vendor profile — payout details & planner credentials</Link>
            </Button>
          ) : (
            <WorkspaceActivation
              trigger={
                <Button variant="outline">
                  <Store className="h-4 w-4" /> List a business / become a planner
                </Button>
              }
            />
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Payout bank details and planner credentials (CAC number, years, packages) are edited on the vendor profile.
            The platform never collects or holds funds.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="font-display text-lg">Planner handover</p>
          <p className="mt-1 text-sm text-muted-foreground">Got a code from your Event Planner? Link their plan to your account.</p>
          <Button asChild variant="outline" className="mt-3"><Link to="/plans"><Ticket className="h-4 w-4" /> Enter a planner code</Link></Button>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="font-display text-lg">Access & security</p>
          <p className="mt-1 text-sm text-muted-foreground">Role: {roles.join(", ") || "couple"}. Reset your password by email.</p>
          <Button variant="outline" className="mt-3" onClick={resetPassword}><KeyRound className="h-4 w-4" /> Send password reset</Button>
          {isVendor && (
            <Button asChild variant="ghost" className="mt-2"><Link to="/vendor"><Store className="h-4 w-4" /> Open vendor studio</Link></Button>
          )}
        </div>
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Data & alerts</p>
        <h2 className="font-display text-2xl font-semibold">Your data, your choice</h2>
        <p className="text-sm text-muted-foreground">
          Download a copy of everything the platform holds, turn on phone alerts for this device, or close the account.
        </p>
      </div>
      <AccountDataCard />
    </div>
  );
}
