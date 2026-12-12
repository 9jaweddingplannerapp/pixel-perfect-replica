import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ChatToggle } from "@/components/booking-chat";
import { PortfolioGallery, ServicesList } from "@/components/vendor-portfolio";
import { LinkCheckPanel } from "@/components/link-check";
import { ReviewsList } from "@/components/vendor-reviews";
import { AppointmentsToggle, VendorCalendar } from "@/components/appointments";
import { PaymentBadge, PaymentTracker } from "@/components/payment-tracker";
import { PaymentSchedule } from "@/components/payment-schedule";
import { PlanHandoffCard } from "@/components/plan-handoff";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BOOKING_STATUS_LABEL, niceDate } from "@/lib/ng";
import { vendorNextStatuses, type BookingStatus } from "@/lib/booking-rules";
import { autoApprovalDeadline, countdownProgress, secondsUntil, validateSocialLinks } from "@/lib/vendor-verification";
import { downloadVendorPackage } from "@/lib/package";
import { NG_BANKS, PLANNER_PACKAGES, validAccountNumber } from "@/lib/planner";
import { VendorBlackouts } from "@/components/vendor-blackouts";
import { WorkspaceActivation } from "@/components/workspace-activation";
import { selectClass } from "@/components/vendor-filters";
import { PRICE_TIERS } from "@/lib/vendor-search";
import { isPlausiblePhone } from "@/lib/vendor-contact";
import { PricingPanel, useMyEntitlements } from "@/components/entitlements";
import { sendLifecycleEmail } from "@/lib/lifecycle-email.functions";
import { hasVendorPro, portfolioImageLimit } from "@/lib/entitlements";
import type { Database } from "@/integrations/supabase/types";

export const VENDOR_TABS = ["bookings", "calendar", "clients", "payments", "services", "portfolio", "reviews", "profile"] as const;
export type VendorTab = (typeof VENDOR_TABS)[number];

export const Route = createFileRoute("/_authenticated/vendor")({
  // Deep-linkable tabs so the mobile bar can open Bookings, Calendar or Payments directly.
  validateSearch: (search: Record<string, unknown>): { tab?: VendorTab } => ({
    tab: typeof search.tab === "string" && (VENDOR_TABS as readonly string[]).includes(search.tab) ? (search.tab as VendorTab) : undefined,
  }),
  head: () => ({ meta: [{ title: "Vendor dashboard — 9Ja Wedding Planner" }, { name: "description", content: "Manage your vendor business." }, { property: "og:title", content: "Vendor dashboard" }, { property: "og:description", content: "Manage your vendor business." }] }),
  component: VendorDash,
});

const ACTION: Record<string, string> = { CONFIRMED: "Accept", DECLINED: "Decline", RESCHEDULE_REQUESTED: "Request reschedule", IN_PROGRESS: "Start", COMPLETED: "Mark completed", CANCELLED: "Cancel" };

type VendorRow = Database["public"]["Tables"]["vendors"]["Row"];

type BookingRow = {
  id: string;
  service: string;
  couple_names: string | null;
  status: string;
  wedding_date: string | null;
  requested_at: string | null;
  location: string | null;
  service_method: string;
  guest_count: number | null;
  details: string | null;
  notes: string | null;
  agreed_fee: number | null;
  amount_received: number;
  vendor_note: string | null;
  planner_name: string | null;
};

// 40-second verification countdown with a progress ring. When it finishes the vendor
// dashboard asks the database to complete the automated approval.
function VerificationCountdown({ vendorId, deadline, onApproved }: { vendorId: string; deadline: string; onApproved: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const attempted = useRef(false);
  const remaining = secondsUntil(deadline, now);
  const progress = countdownProgress(remaining);
  const circumference = 2 * Math.PI * 20;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (remaining > 0 || attempted.current) return;
    attempted.current = true;
    supabase.rpc("approve_verified_vendor", { _vendor: vendorId }).then(({ error }) => {
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Your profile is approved and now visible to couples.");
      onApproved();
    });
  }, [remaining, vendorId, onApproved]);

  return (
    <div className="mt-3 flex items-center gap-4 rounded-xl bg-gradient-emerald px-4 py-3 text-primary-foreground">
      <div className="relative h-16 w-16 shrink-0">
        <svg viewBox="0 0 48 48" className="h-16 w-16 -rotate-90" aria-hidden="true">
          <circle cx="24" cy="24" r="20" className="fill-none stroke-primary-foreground/25" strokeWidth="4" />
          <circle cx="24" cy="24" r="20" className="fill-none stroke-gold transition-all duration-500" strokeWidth="4" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)} strokeLinecap="round" />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-display text-lg font-semibold text-gold">{remaining}s</span>
      </div>
      <div>
        <p className="font-semibold">Verifying your social profile…</p>
        <p className="text-sm opacity-85">
          {remaining > 0
            ? `Auto-approval completes in ${remaining} second${remaining === 1 ? "" : "s"} — no admin action needed. Keep this tab open.`
            : "Finishing your verification…"}
        </p>
      </div>
    </div>
  );
}

function VendorDash() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const alertParticipants = useServerFn(sendLifecycleEmail);
  const { tab } = Route.useSearch();
  const navigate = useNavigate();
  const vendor = useQuery({
    queryKey: ["my-vendor", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("vendors").select("*").eq("user_id", user!.id).maybeSingle()).data,
  });
  const payout = useQuery({
    queryKey: ["my-payout", vendor.data?.id],
    enabled: !!vendor.data,
    queryFn: async () => (await supabase.from("vendor_payout_accounts").select("*").eq("vendor_id", vendor.data!.id).maybeSingle()).data,
  });
  // The number lives in vendor_contacts; the owner may read and write their own row.
  const contact = useQuery({
    queryKey: ["my-vendor-contact", vendor.data?.id],
    enabled: !!vendor.data,
    queryFn: async () => (await supabase.from("vendor_contacts").select("*").eq("vendor_id", vendor.data!.id).maybeSingle()).data,
  });
  const bookings = useQuery({
    queryKey: ["vendor-bookings", vendor.data?.id],
    enabled: !!vendor.data,
    queryFn: async () => (await supabase.from("bookings").select("*").eq("vendor_id", vendor.data!.id).order("created_at", { ascending: false })).data ?? [],
  });
  const isPlanner = vendor.data?.categories.includes("Event Planner") ?? false;
  const clientPlans = useQuery({
    queryKey: ["planner-plans", vendor.data?.id],
    enabled: !!vendor.data && isPlanner,
    queryFn: async () => (await supabase.from("wedding_plans").select("*").eq("planner_id", vendor.data!.id).order("created_at", { ascending: false })).data ?? [],
  });
  const [form, setForm] = useState({
    business_name: "", description: "", city: "", state: "", service_areas: "", price_range: "", price_tier: "", social: "",
    phone: "", cac: "", years: "",
  });
  const [bank, setBankState] = useState({ bank_name: "", account_number: "", account_name: "" });
  const [packages, setPackages] = useState<string[]>([]);
  useEffect(() => {
    const v = vendor.data;
    if (v) {
      setForm((cur) => ({
        ...cur,
        business_name: v.business_name, description: v.description ?? "", city: v.city ?? "", state: v.state ?? "",
        service_areas: v.service_areas ?? "", price_range: v.price_range ?? "", price_tier: v.price_tier ?? "", social: v.social_links.join(", "),
        cac: v.cac_number ?? "", years: v.years_experience == null ? "" : String(v.years_experience),
      }));
      setPackages(v.planning_packages ?? []);
    }
  }, [vendor.data]);
  useEffect(() => {
    const p = payout.data;
    setBankState({ bank_name: p?.bank_name ?? "", account_number: p?.account_number ?? "", account_name: p?.account_name ?? "" });
  }, [payout.data]);
  useEffect(() => {
    setForm((cur) => ({ ...cur, phone: contact.data?.phone ?? "" }));
  }, [contact.data]);

  if (vendor.isLoading) return <p className="p-8">Loading…</p>;
  const v = vendor.data;
  if (!v) {
    return (
      <div className="mx-auto max-w-lg space-y-3 p-8">
        <p className="font-display text-2xl">No business workspace on this account yet</p>
        <p className="text-sm text-muted-foreground">
          Activate a vendor or planner workspace here — you do not need a second account, and your couple plans stay
          exactly where they are.
        </p>
        <WorkspaceActivation trigger={<Button>List a business / become a planner</Button>} />
      </div>
    );
  }

  // Paid tier: the search boost, the Pro badge and the larger portfolio all read this.
  const entitlements = useMyEntitlements();
  const pro = hasVendorPro(entitlements.data);

  const bookingRows = (bookings.data ?? []) as BookingRow[];
  const paymentRows = bookingRows.map((b) => ({
    id: b.id,
    label: `${b.couple_names ?? "Client"} · ${b.service}`,
    detail: b.wedding_date ? `Wedding ${niceDate(b.wedding_date)}` : null,
    agreed: Number(b.agreed_fee ?? 0),
    received: Number(b.amount_received ?? 0),
  }));

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const { valid, invalid } = validateSocialLinks(form.social);
    if (valid.length === 0) return toast.error("Add at least one Instagram, TikTok, Facebook, Eloity or website link so we can verify your business.");
    if (invalid.length) return toast.error(`These links are not valid: ${invalid.join(", ")}`);
    const bankStarted = !!(bank.bank_name.trim() || bank.account_number.trim() || bank.account_name.trim());
    if (bankStarted) {
      if (!bank.bank_name.trim() || !bank.account_name.trim()) return toast.error("Add the bank name and account name that match your account number.");
      if (!validAccountNumber(bank.account_number)) return toast.error("Account number must be exactly 10 digits.");
    }
    if (!isPlausiblePhone(form.phone)) return toast.error("Enter a phone number with at least 7 digits, or leave it blank.");
    const years = form.years.trim() === "" ? null : Number(form.years);
    if (years !== null && (!Number.isInteger(years) || years < 0 || years > 70)) return toast.error("Years in planning must be a whole number between 0 and 70.");
    const startVerification = v!.status === "pending" && !v!.social_verified;
    const { error } = await supabase.from("vendors").update({
      business_name: form.business_name, description: form.description, city: form.city, state: form.state,
      service_areas: form.service_areas, price_range: form.price_range || null, price_tier: form.price_tier || null,
      social_links: valid,
      ...(isPlanner ? { cac_number: form.cac.trim() || null, years_experience: years, planning_packages: packages } : {}),
      ...(startVerification ? { social_verified: true, auto_approval_at: autoApprovalDeadline() } : {}),
    }).eq("id", v!.id);
    if (error) return toast.error(error.message);

    // Payout details live in their own table so they are never public with the profile.
    if (bankStarted) {
      const { error: payoutError } = await supabase.from("vendor_payout_accounts").upsert({
        vendor_id: v!.id,
        bank_name: bank.bank_name.trim(),
        account_number: bank.account_number.trim(),
        account_name: bank.account_name.trim(),
      }, { onConflict: "vendor_id" });
      if (payoutError) return toast.error(`Profile saved, but the payout account was not: ${payoutError.message}`);
    } else if (payout.data) {
      await supabase.from("vendor_payout_accounts").delete().eq("vendor_id", v!.id);
    }

    // Saved beside the profile, never on it: the public vendor row must not carry a number.
    const phone = form.phone.trim();
    const { error: contactError } = await supabase
      .from("vendor_contacts")
      .upsert({ vendor_id: v!.id, phone: phone || null }, { onConflict: "vendor_id" });
    if (contactError) return toast.error(`Profile saved, but the phone number was not: ${contactError.message}`);

    toast.success(startVerification ? "Profile saved. Your 40-second verification has started." : "Profile saved");
    qc.invalidateQueries({ queryKey: ["my-vendor"] });
    qc.invalidateQueries({ queryKey: ["my-payout"] });
    qc.invalidateQueries({ queryKey: ["my-vendor-contact"] });
  }

  async function act(id: string, status: BookingStatus) {
    const note = status === "DECLINED" || status === "RESCHEDULE_REQUESTED" ? prompt("Add a note for the client (optional)") : null;
    const { error } = await supabase.from("bookings").update({ status, ...(note ? { vendor_note: note } : {}) }).eq("id", id);
    if (error) return toast.error(error.message);
    // The couple may be offline when the vendor accepts or declines; email them as well.
    void alertParticipants({
      data: {
        bookingId: id,
        kind: status === "DECLINED" ? "cancellation" : "booking",
        dedupeKey: `booking-${id}-${status}-${Date.now()}`,
        ...(note ? { detail: note } : {}),
      },
    }).catch(() => {});
    toast.success("Booking updated");
    qc.invalidateQueries({ queryKey: ["vendor-bookings"] });
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const setBank = (k: keyof typeof bank) => (e: React.ChangeEvent<HTMLInputElement>) => setBankState({ ...bank, [k]: e.target.value });
  const pending = bookingRows.filter((b) => b.status === "PENDING_VENDOR_CONFIRMATION").length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">{isPlanner ? "Planner dashboard" : "Vendor dashboard"}</p>
          <h1 className="flex flex-wrap items-center gap-2 text-4xl font-semibold">
            {v.business_name}
            {pro && (
              <span className="rounded-full bg-gold/20 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-foreground">Pro</span>
            )}
          </h1>
        </div>
        <Button variant="outline" onClick={() => downloadVendorPackage(v.id).catch((e) => toast.error(e.message))}>
          <Download className="h-4 w-4" /> Download client package
        </Button>
      </div>
      {v.status === "suspended" || v.status === "blacklisted" ? (
        <div role="alert" className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <p className="font-semibold text-destructive">
            {v.status === "blacklisted" ? "This business has been blacklisted" : "This business is suspended"}
          </p>
          <p className="mt-1">
            Your profile is hidden from couples, and new booking requests are blocked. Existing bookings, chats and
            payments stay visible so open work can be finished.
          </p>
          <p className="mt-2 text-sm">
            <span className="font-semibold">Reason:</span> {v.status_reason ?? "Not recorded"}
            {v.status_updated_at && <> · {niceDate(v.status_updated_at)}</>}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            To appeal or ask for reinstatement, email{" "}
            <a href="mailto:9jaweddingplanner@gmail.com" className="text-primary underline">9jaweddingplanner@gmail.com</a>{" "}
            with your business name and any evidence.
          </p>
        </div>
      ) : (
        <div className={`mt-3 rounded-xl px-4 py-3 text-sm ${v.status === "approved" ? "bg-accent" : "bg-secondary"}`}>
          {v.status === "approved" && "Your profile is approved and visible to couples."}
          {v.status === "pending" && !v.social_verified && "Your application is pending. Add a valid Instagram, TikTok, Facebook, Eloity or website link and save your profile to start the 40-second verification."}
          {v.status === "pending" && v.social_verified && v.auto_approval_at && "Your profile is in the final verification window and will be approved automatically."}
          {v.status === "declined" && `Your application was declined${v.decline_reason ? `: ${v.decline_reason}` : "."}`}
        </div>
      )}
      {v.status === "pending" && v.social_verified && v.auto_approval_at && (
        <VerificationCountdown
          key={v.auto_approval_at}
          vendorId={v.id}
          deadline={v.auto_approval_at}
          onApproved={() => qc.invalidateQueries({ queryKey: ["my-vendor"] })}
        />
      )}

      <Tabs
        value={tab && (tab !== "clients" || isPlanner) ? tab : "bookings"}
        onValueChange={(value) => navigate({ to: "/vendor", search: { tab: value as VendorTab }, replace: true })}
        className="mt-6"
      >
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="bookings">New clients & bookings {pending > 0 && `(${pending})`}</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          {isPlanner && <TabsTrigger value="clients">Client Wedding Plans</TabsTrigger>}
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="services">Services</TabsTrigger>
          <TabsTrigger value="portfolio">Portfolio</TabsTrigger>
          <TabsTrigger value="reviews">Reviews</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
        </TabsList>

        <TabsContent value="bookings" className="space-y-3 pt-4">
          {bookingRows.length === 0 && <p className="text-muted-foreground">No booking requests yet.</p>}
          {bookingRows.map((b) => (
            <div key={b.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap justify-between gap-2"><p className="font-display text-xl">{b.couple_names} · {b.service}</p><span className="rounded-full bg-accent px-2 py-0.5 text-xs">{BOOKING_STATUS_LABEL[b.status]}</span></div>
              <p className="text-sm text-muted-foreground">Wedding {niceDate(b.wedding_date)} · Requested {b.requested_at ? new Date(b.requested_at).toLocaleString() : "—"} · {b.service_method} · {b.location} {b.guest_count ? `· ${b.guest_count} guests` : ""}</p>
              {b.details && <p className="mt-1 text-sm">{b.details}</p>}
              {b.notes && <p className="text-sm text-muted-foreground">{b.notes}</p>}
              {b.planner_name && (
                <p className="mt-1 text-xs uppercase tracking-wider text-gold">Booked by {b.planner_name} (Event Planner) — couple and planner share this booking and chat</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {vendorNextStatuses(b.status as BookingStatus).map((s) => <Button key={s} size="sm" variant={s === "CONFIRMED" ? "default" : "outline"} onClick={() => act(b.id, s)}>{ACTION[s]}</Button>)}
              </div>
              <ChatToggle bookingId={b.id} />
              <AppointmentsToggle bookingId={b.id} audience="vendor" />
            </div>
          ))}
        </TabsContent>

        <TabsContent value="calendar" className="space-y-4 pt-4">
          <VendorBlackouts vendorId={v.id} />
          <VendorCalendar vendorId={v.id} />
        </TabsContent>

        {isPlanner && (
          <TabsContent value="clients" className="space-y-4 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="max-w-xl">
                <p className="font-semibold">Client wedding plans</p>
                <p className="text-sm text-muted-foreground">
                  Create a plan for a couple and you are assigned as their Event Planner. Hand the plan over to their own
                  account and both of you can manage the budget, checklist, guests and vendor bookings.
                </p>
              </div>
              <Button asChild><Link to="/plans/new" search={{ client: true }}><Plus /> Create Plan for Client</Link></Button>
            </div>
            {clientPlans.data?.length === 0 && <p className="text-sm text-muted-foreground">No client plans yet. Create one to start managing a couple's wedding.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {clientPlans.data?.map((p) => (
                <div key={p.id} className="rounded-2xl border border-border bg-card p-4">
                  <Link to="/plans/$planId" params={{ planId: p.id }} className="block hover:text-primary">
                    <p className="font-display text-xl font-semibold">{p.couple_names}</p>
                    <p className="text-sm text-muted-foreground">{niceDate(p.wedding_date)} · {p.wedding_type} · {[p.city, p.state].filter(Boolean).join(", ") || "Location not set"}</p>
                    <p className="mt-1 text-xs uppercase tracking-wider text-gold">{p.status}</p>
                  </Link>
                  <PlanHandoffCard
                    planId={p.id}
                    coupleUserId={p.couple_user_id}
                    code={p.handoff_code}
                    expiresAt={p.handoff_expires_at}
                    onCreated={() => qc.invalidateQueries({ queryKey: ["planner-plans"] })}
                  />
                </div>
              ))}
            </div>
          </TabsContent>
        )}

        <TabsContent value="payments" className="space-y-4 pt-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm font-semibold">Payout account</p>
            {payout.data ? (
              <p className="mt-1 text-sm">{payout.data.bank_name} · {payout.data.account_number} · {payout.data.account_name}</p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">No bank account on file yet. Add it on the Profile tab so couples and planners know where to transfer deposits and balances.</p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">Printed on your client package and shown to the couples you book. 9Ja Wedding Planner does not collect or hold funds.</p>
          </div>
          <PaymentTracker title="Client payments" rows={paymentRows} empty="No client fees yet. Agree a fee on a booking to start tracking payments." />
          <PricingPanel audience="vendor" />
          <div className="grid gap-3 sm:grid-cols-2">
            {bookingRows.map((b) => (
              <div key={b.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-lg">{b.couple_names ?? "Client"} · {b.service}</p>
                  <PaymentBadge agreed={Number(b.agreed_fee ?? 0)} received={Number(b.amount_received ?? 0)} />
                </div>
                <p className="text-xs text-muted-foreground">{niceDate(b.wedding_date)} · {BOOKING_STATUS_LABEL[b.status]}</p>
                <PaymentSchedule
                  bookingId={b.id}
                  editable
                  agreedFee={b.agreed_fee}
                  weddingDate={b.wedding_date}
                  title="Payment schedule"
                />
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="services" className="pt-4"><ServicesList vendorId={v.id} editable categories={v.categories} /></TabsContent>
        <TabsContent value="portfolio" className="pt-4"><PortfolioGallery vendorId={v.id} editable categories={v.categories} maxImages={portfolioImageLimit(pro)} /></TabsContent>
        <TabsContent value="reviews" className="pt-4"><ReviewsList vendorId={v.id} canReply /></TabsContent>
        <TabsContent value="profile" className="pt-4">
          <form onSubmit={saveProfile} className="grid gap-3 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label>Business name</Label><Input value={form.business_name} onChange={set("business_name")} /></div>
            <div><Label>City</Label><Input value={form.city} onChange={set("city")} /></div>
            <div><Label>State</Label><Input value={form.state} onChange={set("state")} /></div>
            <div>
              <Label>Phone number</Label>
              <Input type="tel" value={form.phone} onChange={set("phone")} placeholder="+234 803 000 0000" />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Private — only you, platform admins, and a couple or planner with a booking with you can see it.
              </p>
            </div>
            <div className="sm:col-span-2"><Label>Service areas</Label><Input value={form.service_areas} onChange={set("service_areas")} /></div>
            <div><Label>Prices / price range</Label><Input value={form.price_range} onChange={set("price_range")} placeholder="e.g. ₦150,000 – ₦400,000" /></div>
            <div>
              <Label>Price tier</Label>
              <select className={selectClass} value={form.price_tier} onChange={(e) => setForm({ ...form, price_tier: e.target.value })}>
                <option value="">Not set</option>
                {PRICE_TIERS.map((t) => <option key={t.id} value={t.id}>{t.symbol} {t.label} — {t.hint}</option>)}
              </select>
              <p className="mt-1 text-[11px] text-muted-foreground">Used by the couple's budget filter.</p>
            </div>
            <div className="sm:col-span-2 rounded-xl border border-border bg-secondary/40 p-3">
              <p className="text-sm font-semibold">Payout account</p>
              <p className="text-xs text-muted-foreground">Where couples and planners transfer deposits and balances. Nigerian bank transfers only.</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Bank name</Label>
                  <Input list="ng-banks" value={bank.bank_name} onChange={setBank("bank_name")} placeholder="e.g. Guaranty Trust Bank (GTBank)" />
                  <datalist id="ng-banks">{NG_BANKS.map((b) => <option key={b} value={b} />)}</datalist>
                </div>
                <div><Label>Account number</Label><Input inputMode="numeric" maxLength={10} value={bank.account_number} onChange={setBank("account_number")} placeholder="10 digits" /></div>
                <div className="sm:col-span-2"><Label>Account name</Label><Input value={bank.account_name} onChange={setBank("account_name")} placeholder="Exactly as it appears on the account" /></div>
              </div>
            </div>
            {isPlanner && (
              <div className="sm:col-span-2 rounded-xl border border-border bg-secondary/40 p-3">
                <p className="text-sm font-semibold">Planner credentials</p>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div><Label>CAC / RC number</Label><Input value={form.cac} onChange={set("cac")} placeholder="e.g. RC 1234567" /></div>
                  <div><Label>Years in planning</Label><Input type="number" min={0} max={70} value={form.years} onChange={set("years")} /></div>
                </div>
                <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Packages you offer</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {PLANNER_PACKAGES.map((name) => (
                    <button
                      type="button"
                      key={name}
                      aria-pressed={packages.includes(name)}
                      onClick={() => setPackages((cur) => (cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name]))}
                      className={`rounded-full border px-2.5 py-1 text-xs ${packages.includes(name) ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                    >{name}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="sm:col-span-2"><Label>Description</Label><Textarea rows={5} value={form.description} onChange={set("description")} /></div>
            <div className="sm:col-span-2">
              <Label>Social links</Label>
              <Input
                value={form.social}
                onChange={set("social")}
                placeholder="https://eloity.com/yourbrand, https://instagram.com/yourbrand"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Eloity, Instagram, TikTok, Facebook or your website. Saving a valid link starts the 40-second automatic
                verification for pending profiles, and each link shows as a branded pill on your public storefront. Your
                phone number stays private and is used for booking alerts only.
              </p>
            </div>
            <div className="sm:col-span-2">
              <LinkCheckPanel vendorId={v.id} links={v.social_links} />
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-2">Categories: {v.categories.join(", ")}</p>
            <Button type="submit" className="sm:col-span-2">Save profile</Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
}
