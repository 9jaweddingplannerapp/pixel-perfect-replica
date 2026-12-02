import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, CheckEmail, usePendingEmail, friendlySignupError } from "@/components/auth-shell";
import { RoleNote, RoleTabs } from "@/components/register-roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { selectClass, useCategories } from "@/components/vendor-filters";
import { NG_STATES } from "@/lib/ng";
import { MAX_VENDOR_CATEGORIES } from "@/lib/booking-rules";
import { validateSocialLinks } from "@/lib/vendor-verification";
import { PLANNER_CATEGORY } from "@/lib/planner";

export const Route = createFileRoute("/register/vendor")({
  head: () => ({
    meta: [
      { title: "Join as a Vendor — 9Ja Wedding Planner" },
      { name: "description", content: "List your wedding business and receive booking requests from couples across Nigeria." },
      { property: "og:title", content: "Join as a Vendor" },
      { property: "og:description", content: "Reach couples planning weddings in Nigeria." },
    ],
  }),
  component: VendorRegister,
});

function VendorRegister() {
  const p = usePendingEmail();
  const cats = useCategories();
  const [f, setF] = useState({ full_name: "", email: "", phone: "", password: "", confirm: "", business_name: "", primary: "", city: "", state: "Lagos", service_areas: "", description: "", social: "" });
  const [extra, setExtra] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  function toggleExtra(c: string) {
    if (extra.includes(c)) setExtra(extra.filter((x) => x !== c));
    else if (extra.length < MAX_VENDOR_CATEGORIES - 1) setExtra([...extra, c]);
    else toast.info("You can choose up to two additional categories.");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.primary) return toast.error("Choose your primary category.");
    if (f.password.length < 8) return toast.error("Password must be at least 8 characters.");
    if (f.password !== f.confirm) return toast.error("Passwords do not match.");
    const { valid: links, invalid } = validateSocialLinks(f.social);
    if (links.length === 0) return toast.error("Add at least one Instagram, TikTok, Facebook, Eloity or website link.");
    if (invalid.length) return toast.error(`These links are not valid: ${invalid.join(", ")}`);
    if (f.description.length < 30) return toast.error("Please describe your business (at least 30 characters).");
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: {
        emailRedirectTo: window.location.origin + "/login",
        data: {
          role: "vendor", full_name: f.full_name, phone: f.phone, city: f.city, state: f.state,
          business_name: f.business_name, categories: [f.primary, ...extra.filter((x) => x !== f.primary)],
          service_areas: f.service_areas, description: f.description, social_links: links,
        },
      },
    });
    setBusy(false);
    if (error) return toast.error(friendlySignupError(error.message));
    if (data.user && data.user.identities?.length === 0) return toast.error("An account with this email already exists.");
    p.set(f.email.trim());
  }

  if (p.pending) return <AuthShell title="Application received"><CheckEmail email={p.pending} onReset={p.clear} /><p className="mt-4 text-center text-xs text-muted-foreground">After confirming your email, your profile will be reviewed before it appears in search.</p></AuthShell>;

  return (
    <AuthShell title="Join as a Vendor" subtitle="Your profile is reviewed before going live.">
      <RoleTabs current="vendor" />
      <RoleNote />
      <form onSubmit={submit} className="mt-5 space-y-3">
        <div><Label>Full name</Label><Input value={f.full_name} onChange={set("full_name")} required /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Email</Label><Input type="email" value={f.email} onChange={set("email")} required /></div>
          <div><Label>Phone</Label><Input type="tel" value={f.phone} onChange={set("phone")} required /></div>
        </div>
        <div><Label>Business name</Label><Input value={f.business_name} onChange={set("business_name")} required /></div>
        <div><Label>Primary category</Label>
          <select className={selectClass} value={f.primary} onChange={set("primary")} required>
            <option value="">Choose…</option>
            {cats.data?.filter((c) => c !== PLANNER_CATEGORY).map((c) => <option key={c}>{c}</option>)}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            Plan whole weddings? <Link to="/register/planner" className="text-primary underline">Join as an Event Planner</Link> instead.
          </p></div>
        <div>
          <Label>Additional categories (up to 2)</Label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {cats.data?.filter((c) => c !== f.primary && c !== PLANNER_CATEGORY).map((c) => (
              <button type="button" key={c} onClick={() => toggleExtra(c)} className={`rounded-full border px-2.5 py-1 text-xs ${extra.includes(c) ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{c}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>City</Label><Input value={f.city} onChange={set("city")} required /></div>
          <div><Label>State</Label><select className={selectClass} value={f.state} onChange={set("state")}>{NG_STATES.map((s) => <option key={s}>{s}</option>)}</select></div>
        </div>
        <div><Label>Service areas</Label><Input value={f.service_areas} onChange={set("service_areas")} placeholder="e.g. Lekki, Ikeja, Abeokuta" required /></div>
        <div><Label>Business description</Label><Textarea value={f.description} onChange={set("description")} required /></div>
        <div>
          <Label>Social media link(s)</Label>
          <Input value={f.social} onChange={set("social")} placeholder="https://instagram.com/yourbusiness" required />
          <p className="mt-1 text-xs text-muted-foreground">Instagram, TikTok, Facebook, Eloity or a website. These links are verified to start your 40-second approval.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Password</Label><Input type="password" value={f.password} onChange={set("password")} required minLength={8} /></div>
          <div><Label>Confirm password</Label><Input type="password" value={f.confirm} onChange={set("confirm")} required /></div>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting…" : "Submit application"}</Button>
      </form>
      <p className="mt-4 text-center text-sm">Already registered? <Link to="/login" className="text-primary underline">Sign in</Link></p>
    </AuthShell>
  );
}
