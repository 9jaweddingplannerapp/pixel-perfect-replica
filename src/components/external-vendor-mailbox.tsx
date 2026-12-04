import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Copy, Mail, MessageCircle, Send, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { selectClass } from "./vendor-filters";
import { validateInvite } from "@/lib/external-invites";
import { inviteUrl, newInviteToken, rfpPitch, smsAlert, smsLink, whatsappLink } from "@/lib/invite-links";
import { dispatchVendorAlert, sendVendorRfpEmail, type DeliveryResult } from "@/lib/outreach.functions";
import { niceDate } from "@/lib/ng";
import type { ExternalVendor } from "@/lib/external-directory";

type MailboxPlan = {
  couple_names: string;
  wedding_date: string | null;
  venue: string | null;
  city: string | null;
  state: string | null;
  currency?: string;
};

type Dispatch = { token: string; link: string; pitch: string; whatsapp: string; sms: string };

type Channel = "whatsapp" | "sms" | "link" | "email";

const CHANNEL_LABEL: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  sms: "SMS",
  link: "Copied link",
  email: "Email",
};

// Slide-out mailbox drawer for an external (not registered) vendor recommendation.
// Saving the request creates a deal token; the planner then sends the RFP link over
// WhatsApp or SMS because Nigerian artisans rarely read email.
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
  const [dispatch, setDispatch] = useState<Dispatch | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const sendEmail = useServerFn(sendVendorRfpEmail);
  const dispatchAlert = useServerFn(dispatchVendorAlert);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailResult, setEmailResult] = useState<DeliveryResult | null>(null);
  const [alertResults, setAlertResults] = useState<DeliveryResult[]>([]);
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

    const token = newInviteToken();
    const budget = form.budget ? Number(form.budget) : null;
    const link = inviteUrl(token);
    const details = {
      vendorName: vendor.name,
      category: form.category,
      // The plan record has no planner name; the landing page resolves who sent it.
      plannerName: "",
      coupleNames: form.couple_names,
      weddingDate: form.wedding_date ? niceDate(form.wedding_date) : null,
      location: form.location || [vendor.city, vendor.state].filter(Boolean).join(", "),
      budget,
      currency: plan?.currency ?? "NGN",
      link,
    };

    setBusy(true);
    const { error } = await supabase.from("external_vendor_invites").insert({
      plan_id: planId,
      client_id: user.id,
      invite_token: token,
      category: form.category,
      vendor_name: vendor.name,
      vendor_email: vendor.email,
      vendor_phone: vendor.phone,
      state: vendor.state,
      city: vendor.city,
      wedding_date: form.wedding_date || null,
      budget_allocated: budget,
      message: form.message,
    });
    setBusy(false);
    if (error) return toast.error(error.message);

    setDispatch({
      token,
      link,
      pitch: rfpPitch(details),
      whatsapp: whatsappLink(vendor.phone, rfpPitch(details)),
      sms: smsLink(vendor.phone, smsAlert(details)),
    });
    setChannels([]);
    setEmailResult(null);
    setAlertResults([]);
    toast.success(`Request saved for ${vendor.name}. Send the RFP link now.`);
    qc.invalidateQueries({ queryKey: ["external-invites", planId] });
    // Automatic gateway attempt. If Termii is not configured this resolves with
    // `configured: false` and the one-tap WhatsApp / SMS buttons stay in charge.
    void attemptGatewayAlert(token);
  }

  async function attemptGatewayAlert(token: string) {
    try {
      const results = await dispatchAlert({ data: { token, channels: ["sms", "whatsapp"] } });
      setAlertResults(results);
      const sent = results.filter((r) => r.ok);
      if (sent.length) toast.success(`Gateway alert sent: ${sent.map((r) => CHANNEL_LABEL[r.channel]).join(", ")}`);
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      setAlertResults([{ channel: "sms", ok: false, configured: true, message, remaining: null }]);
    }
  }

  async function emailBrief() {
    if (!dispatch) return;
    setEmailBusy(true);
    try {
      const result = await sendEmail({ data: { token: dispatch.token } });
      setEmailResult(result);
      if (result.ok) {
        setChannels((prev) => Array.from(new Set([...prev, "email" as Channel])));
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      setEmailResult({ channel: "email", ok: false, configured: true, message, remaining: null });
      toast.error(message);
    }
    setEmailBusy(false);
  }

  async function record(channel: Channel) {
    if (!dispatch) return;
    const next = [...new Set([...channels, channel])];
    setChannels(next);
    await supabase
      .from("external_vendor_invites")
      .update({ notified_channels: next, last_notified_at: new Date().toISOString() })
      .eq("invite_token", dispatch.token);
    qc.invalidateQueries({ queryKey: ["external-invites", planId] });
  }

  async function sendOn(channel: "whatsapp" | "sms") {
    if (!dispatch) return;
    const target = channel === "whatsapp" ? dispatch.whatsapp : dispatch.sms;
    if (channel === "whatsapp") window.open(target, "_blank", "noopener");
    else window.location.href = target;
    await record(channel);
  }

  async function copyLink() {
    if (!dispatch) return;
    try {
      await navigator.clipboard.writeText(dispatch.link);
      await record("link");
      toast.success("RFP link copied");
    } catch {
      toast.error("Could not copy the link — select it and copy manually.");
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-gold" /> {dispatch ? "Send the RFP" : "Mailbox"} — {vendor.name}
          </SheetTitle>
          <SheetDescription>
            External recommendation, not registered on 9Ja Wedding Planner. We log the request against your plan and give
            you a private link the vendor can claim.
          </SheetDescription>
        </SheetHeader>

        {dispatch ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-primary/40 bg-primary/5 p-4 text-sm">
              <p className="font-semibold">Request saved. Now send the link.</p>
              <p className="mt-1 text-muted-foreground">
                {vendor.name} sees the date, location and budget, then claims the job in one tap — which creates their
                vendor profile and opens the conversation on the platform.
              </p>
            </div>

            <div>
              <Label>Official RFP link</Label>
              <div className="flex gap-2">
                <Input readOnly value={dispatch.link} onFocus={(e) => e.currentTarget.select()} />
                <Button type="button" variant="outline" size="icon" aria-label="Copy RFP link" onClick={copyLink}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Button type="button" className="sm:col-span-2" onClick={emailBrief} disabled={emailBusy || !vendor.email}>
                <Mail className="h-4 w-4" /> {emailBusy ? "Emailing the brief…" : `Email the brief to ${vendor.name.split(" ")[0]}`}
              </Button>
              <Button type="button" onClick={() => sendOn("whatsapp")}>
                <MessageCircle className="h-4 w-4" /> WhatsApp {vendor.name.split(" ")[0]}
              </Button>
              <Button type="button" variant="outline" onClick={() => sendOn("sms")}>
                <Smartphone className="h-4 w-4" /> Send by SMS
              </Button>
            </div>

            {emailResult && (
              <p className={`text-xs ${emailResult.ok ? "text-primary" : "text-muted-foreground"}`}>{emailResult.message}</p>
            )}
            {alertResults.length > 0 && (
              <ul className="space-y-0.5 text-[11px] text-muted-foreground">
                {alertResults.map((r) => (
                  <li key={r.channel}>
                    <span className="font-semibold capitalize text-foreground">{r.channel}:</span> {r.message}
                  </li>
                ))}
              </ul>
            )}

            <div className="rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">Message preview</p>
              <p className="mt-1 whitespace-pre-wrap">{dispatch.pitch}</p>
            </div>

            {channels.length > 0 && (
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                Recorded:
                {channels.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-accent-foreground">
                    <Check className="h-3 w-3" /> {CHANNEL_LABEL[c]}
                  </span>
                ))}
              </p>
            )}

            <p className="text-xs text-muted-foreground">
              Email, WhatsApp and SMS all carry the same deal link. Sends are counted against your daily allowance (5 emails and
              10 SMS by default, resetting at Lagos midnight); when a gateway is not funded the one-tap buttons above still work and
              nothing is lost. Every open, claim and decline is tracked on the dispatch list.
            </p>
            <Button type="button" variant="ghost" className="w-full" onClick={() => setDispatch(null)}>
              Send another request
            </Button>
          </div>
        ) : (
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
                <Label>Budget allocated ({plan?.currency ?? "NGN"})</Label>
                <Input type="number" min={0} value={form.budget} onChange={set("budget")} placeholder="e.g. 1500000" />
              </div>
            </div>
            <div>
              <Label>Requirements</Label>
              <Textarea rows={7} value={form.message} onChange={set("message")} required />
            </div>
            <div className="rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
              Listing contact · <strong>{vendor.phone}</strong> · {vendor.email} · {vendor.city}, {vendor.state}
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              <Send className="h-4 w-4" /> {busy ? "Saving…" : "Save request & get RFP link"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Mailbox records are saved against this wedding plan. Verify the vendor's identity and bank details before any payment.
            </p>
          </form>
        )}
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
