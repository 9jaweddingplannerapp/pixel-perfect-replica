import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { selectClass } from "./vendor-filters";
import { validateInvite } from "@/lib/external-invites";
import { NG_STATES } from "@/lib/ng";
import type { ExternalVendor } from "@/lib/external-directory";

type MailboxPlan = {
  couple_names: string;
  wedding_date: string | null;
  venue: string | null;
  city: string | null;
  state: string | null;
  currency?: string;
};

// Slide-out mailbox drawer for an external (not registered) vendor recommendation.
export function ExternalVendorMailbox({
  vendor,
  plan,
  planId,
  categories,
  open,
  onOpenChange,
}: {
  vendor: ExternalVendor;
  plan: MailboxPlan | null | undefined;
  planId: string;
  categories: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const locationText = [plan?.venue, plan?.city, plan?.state].filter(Boolean).join(", ");
  const [form, setForm] = useState({
    couple_names: plan?.couple_names ?? "",
    wedding_date: plan?.wedding_date ?? "",
    location: locationText,
    category: vendor.category,
    budget: "",
    message: `Hello ${vendor.name},\n\nWe are planning our wedding and would like to enquire about your ${vendor.category.toLowerCase()} services.\n\nPlease share your availability, packages and pricing.\n\nThank you.`,
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return toast.error("Sign in to send a mailbox inquiry.");
    const check = validateInvite({
      category: form.category,
      vendorName: vendor.name,
      vendorEmail: vendor.email,
      state: vendor.state,
      city: vendor.city,
      budgetAllocated: form.budget,
      message: form.message,
    });
    if (!check.ok) return toast.error(check.error);

    setBusy(true);
    const { error } = await supabase.from("external_vendor_invites").insert({
      plan_id: planId,
      client_id: user.id,
      category: form.category,
      vendor_name: vendor.name,
      vendor_email: vendor.email,
      vendor_phone: vendor.phone,
      state: vendor.state,
      city: vendor.city,
      wedding_date: form.wedding_date || null,
      budget_allocated: form.budget ? Number(form.budget) : null,
      message: form.message,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Inquiry dispatched to ${vendor.name} and logged in your mailbox.`);
    qc.invalidateQueries({ queryKey: ["external-invites", planId] });
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-gold" /> Mailbox — {vendor.name}
          </SheetTitle>
          <SheetDescription>
            External recommendation, not registered on 9Ja Wedding Planner. We record the dispatch in your plan mailbox; you
            still confirm terms and payment directly with the vendor.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <div>
            <Label>Couple name</Label>
            <Input value={form.couple_names} onChange={set("couple_names")} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Wedding date</Label>
              <Input type="date" value={form.wedding_date} onChange={set("wedding_date")} />
            </div>
            <div>
              <Label>Location</Label>
              <Input value={form.location} onChange={set("location")} placeholder="Venue, city, state" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Service needed</Label>
              <select className={selectClass} value={form.category} onChange={set("category")}>
                {[...new Set([vendor.category, ...categories])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>Budget offered ({plan?.currency ?? "NGN"})</Label>
              <Input type="number" min={0} value={form.budget} onChange={set("budget")} placeholder="e.g. 1500000" />
            </div>
          </div>
          <div>
            <Label>Custom message</Label>
            <Textarea rows={7} value={form.message} onChange={set("message")} required />
          </div>
          <div className="rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
            Sending to <strong>{vendor.email}</strong> · {vendor.phone} · {vendor.city}, {vendor.state}
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            <Send className="h-4 w-4" /> {busy ? "Dispatching…" : "Send inquiry & log dispatch"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Mailbox records are saved against this wedding plan. Verify the vendor's identity and bank details before any payment.
          </p>
        </form>
      </SheetContent>
    </Sheet>
  );
}

// Shared external vendor card used by the plan workspace and the public directory.
export function ExternalVendorCard({
  vendor,
  onContact,
  footer,
}: {
  vendor: ExternalVendor;
  onContact?: () => void;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-dashed border-gold/60 bg-card p-5 shadow-elegant">
      <span className="w-fit rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-foreground">
        External recommendation — not registered
      </span>
      <p className="mt-3 font-display text-xl font-semibold">{vendor.name}</p>
      <p className="text-xs text-muted-foreground">
        {vendor.city}, {vendor.state} · {vendor.category}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{vendor.summary}</p>
      <p className="mt-2 text-sm font-medium">{vendor.priceBand}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        {vendor.phone} · {vendor.email}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {onContact && (
          <Button size="sm" variant="outline" onClick={onContact}>
            <Mail className="h-4 w-4" /> Contact via Mailbox
          </Button>
        )}
        {footer}
      </div>
    </div>
  );
}
