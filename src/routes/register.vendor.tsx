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
import { PLANNER_CATEGORY, PLANNER_PACKAGES } from "@/lib/planner";

export const Route = createFileRoute("/register/vendor")({
  // `/register/planner` redirects here with the category preselected, so an Event Planner is
  // one form with extra credential fields rather than a third sign-up journey.
  validateSearch: (search: Record<string, unknown>): { category?: string } => ({
    category: typeof search.category === "string" ? search.category : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Join as a Vendor or Planner — 9Ja Wedding Planner" },
      { name: "description", content: "List your wedding business — caterer, MC, photographer, decorator or event planner — and receive booking requests from couples across Nigeria." },
      { property: "og:title", content: "Join as a Vendor or Planner" },
      { property: "og:description", content: "Reach couples planning weddings in Nigeria." },
    ],
  }),
  component: VendorRegister,
});

function VendorRegister() {
  const p = usePendingEmail();
  const cats = useCategories();
  const { category } = Route.useSearch();
  const [f, setF] = useState({
    full_name: "", email: "", phone: "", password: "", confirm: "", business_name: "",
    primary: category ?? "", city: "", state: "Lagos", service_areas: "", description: "", social: "",
    cac: "", years: "",
  });
  const [extra, setExtra] = useState<string[]>([]);
  const [packages, setPackages] = useState<string[]>(["Full planning"]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  // Planner credentials appear for an Event Planner however they picked it.
  const planner = f.primary === PLANNER_CATEGORY || extra.includes(PLANNER_CATEGORY);

  function toggleExtra(c: string) {
    if (extra.includes(c)) setExtra(extra.filter((x) => x !== c));
    else if (extra.length < MAX_VENDOR_CATEGORIES - 1) setExtra([...extra, c]);
    else toast.info("You can choose up to two additional categories.");
  }

  function togglePackage(name: string) {
    setPackages((cur) => (cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name]));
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
    const years = f.years.trim() === "" ? null : Number(f.years);
    if (planner) {
      if (years !== null && (!Number.isInteger(years) || years < 0 || years > 70)) return toast.error("Years in planning must be a whole number between 0 and 70.");
      if (packages.length === 0) return toast.error("Choose at least one planning package you offer.");
    }

    setBusy(true);
    const categories = [...new Set([f.primary, ...extra])];
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: {
        emailRedirectTo: window.location.origin + "/login",
        data: {
          role: "vendor", full_name: f.full_name, phone: f.phone, city: f.city, state: f.state,
          business_name: f.business_name, categories,
          service_areas: f.service_areas, description: f.description, social_links: links,
          ...(planner
            ? { account_type: "planner", cac_number: f.cac.trim(), years_experience: years, planning_packages: packages }
            : {}),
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
    <AuthShell title="Join as a Vendor or Planner" subtitle="Your profile is reviewed before going live.">
      <RoleTabs current="vendor" />
      <RoleNote />
      <form onSubmit={submit} className="mt-5 space-y-3">
        <div><Label>Full name</Label><Input value={f.full_name} onChange={set("full_name")} required /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Email</Label><Input type="email" value={f.email} onChange={set("email")} required /></div>
          <div><Label>Phone</Label><Input type="tel" value={f.phone} onChange={set("phone")} required /></div>
        </div>
        <div><Label>Business name</Label><Input value={f.business_name} onChange={set("business_name")} required /></div>
        <div>
          <Label>Primary category</Label>
          <select className={selectClass} value={f.primary} onChange={set("primary")} required>
            <option value="">Choose…</option>
            {cats.data?.map((c) => <option key={c}>{c}</option>)}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            Caterer, MC, photographer, decorator… or <strong>Event Planner</strong> if you run whole weddings for clients.
          </p>
        </div>

        {planner && (
          <div className="rounded-xl border border-gold/40 bg-gold/5 p-3">
            <p className="text-sm font-semibold">Planner credentials</p>
            <p className="text-xs text-muted-foreground">Shown to couples comparing planners. Optional except the packages you offer.</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div><Label>CAC / RC number</Label><Input value={f.cac} onChange={set("cac")} placeholder="e.g. RC 1234567" /></div>
              <div><Label>Years in planning</Label><Input type="number" min={0} max={70} value={f.years} onChange={set("years")} placeholder="e.g. 6" /></div>
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Packages you offer</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {PLANNER_PACKAGES.map((name) => (
                <button
                  type="button"
                  key={name}
                  onClick={() => togglePackage(name)}
                  aria-pressed={packages.includes(name)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${packages.includes(name) ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <Label>Additional categories (up to 2)</Label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {cats.data?.filter((c) => c !== f.primary).map((c) => (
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
          <Input
            value={f.social}
            onChange={set("social")}
            placeholder="https://eloity.com/yourbrand, https://instagram.com/yourbrand"
            required
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Eloity, Instagram, TikTok, Facebook or your website. A valid link is verified automatically for fast-track
            40-second approval.
          </p>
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
