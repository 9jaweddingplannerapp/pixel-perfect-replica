import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { selectClass, useCategories } from "./vendor-filters";
import { NG_STATES } from "@/lib/ng";
import { PLANNER_CATEGORY, PLANNER_PACKAGES } from "@/lib/planner";
import { readActivateResult } from "@/lib/workspaces";

/**
 * Activates a business workspace on the current account — no second email address.
 * The vendor row starts `pending` and is finished (description, links, packages, payout
 * details) in the vendor profile, exactly like a signup row.
 */
export function WorkspaceActivation({
  trigger,
  defaultKind = "vendor",
}: {
  trigger?: ReactNode;
  defaultKind?: "vendor" | "planner";
}) {
  const cats = useCategories();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    kind: defaultKind,
    business_name: "",
    category: "",
    city: "",
    state: "Lagos",
    phone: "",
  });
  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (form.kind === "vendor" && !form.category) return toast.error("Choose the service you offer.");
    if (!form.business_name.trim()) return toast.error("Enter your business or planner name.");
    setBusy(true);
    const { data, error } = await supabase.rpc("activate_vendor_workspace", {
      _business_name: form.business_name.trim(),
      _category: form.kind === "planner" ? PLANNER_CATEGORY : form.category,
      _planner: form.kind === "planner",
      ...(form.city.trim() ? { _city: form.city.trim() } : {}),
      ...(form.state ? { _state: form.state } : {}),
      ...(form.phone.trim() ? { _phone: form.phone.trim() } : {}),
    });
    setBusy(false);
    if (error) return toast.error(error.message);

    const result = readActivateResult(data);
    if (!result.ok) return toast.error(result.error ?? "Could not activate the workspace.");

    qc.invalidateQueries();
    toast.success(
      result.created
        ? `${result.businessName ?? "Your workspace"} is ready — finish the profile to go live.`
        : "Business workspace already active.",
    );
    // Reload so the header, drawer and role list pick up the new role.
    window.location.assign("/vendor");
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button variant="outline" className="w-full justify-start">List a business / become a planner</Button>}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Activate a business workspace</DialogTitle>
          <DialogDescription>
            Keep this account and add a vendor or planner workspace to it. You can switch between the two from the
            profile menu at any time.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label>What are you adding?</Label>
            <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-secondary/40 p-1.5">
              {([["vendor", "Service business"], ["planner", "Event planning"]] as const).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={form.kind === kind}
                  onClick={() => setForm({ ...form, kind })}
                  className={`rounded-lg px-2 py-1.5 text-xs ${form.kind === kind ? "bg-card font-semibold shadow-sm" : "text-muted-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>{form.kind === "planner" ? "Planning business name" : "Business name"}</Label>
            <Input value={form.business_name} onChange={set("business_name")} placeholder="e.g. Zircon Events" required />
          </div>
          {form.kind === "vendor" ? (
            <div>
              <Label>Primary category</Label>
              <select className={selectClass} value={form.category} onChange={set("category")} required>
                <option value="">Choose…</option>
                {cats.data?.filter((c) => c !== PLANNER_CATEGORY).map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          ) : (
            <p className="rounded-xl border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
              Planner accounts get the <strong>{PLANNER_CATEGORY}</strong> category automatically, plus{" "}
              {PLANNER_PACKAGES.length} package options, CAC number and years of experience to fill in on the vendor
              profile.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div><Label>City</Label><Input value={form.city} onChange={set("city")} placeholder="e.g. Lekki" /></div>
            <div>
              <Label>State</Label>
              <select className={selectClass} value={form.state} onChange={set("state")}>
                {NG_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <Label>Phone</Label>
            <Input type="tel" value={form.phone} onChange={set("phone")} placeholder="0803 000 0000" />
            <p className="mt-1 text-xs text-muted-foreground">Private — used for booking alerts, never listed publicly.</p>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Activating…" : "Activate workspace"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Your business profile starts as <strong>pending</strong> and appears in search once approved. Nothing about
            your couple workspace changes.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
