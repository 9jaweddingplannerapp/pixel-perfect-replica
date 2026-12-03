import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, BadgeCheck, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { BarBreakdown, TrendChart } from "@/components/admin-charts";
import { compactNaira, naira, usePlatformAnalytics } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

function Kpi({ label, value, note, tone = "default" }: { label: string; value: string | number; note?: string; tone?: "default" | "gold" }) {
  return (
    <div className={`rounded-2xl border border-border p-4 ${tone === "gold" ? "bg-gold/10" : "bg-card"}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function AdminOverview() {
  const qc = useQueryClient();
  const { data: a, isLoading, error } = usePlatformAnalytics();
  const pending = useQuery({
    queryKey: ["admin-pending-vendors"],
    queryFn: async () =>
      (await supabase
        .from("vendors")
        .select("id, business_name, categories, city, state, social_links, social_verified, auto_approval_at, created_at")
        .eq("status", "pending")
        .order("created_at")
        .limit(6)).data ?? [],
  });

  async function decide(id: string, status: "approved" | "declined") {
    const reason = status === "declined" ? prompt("Reason for declining (the vendor is notified)") : null;
    if (status === "declined" && !reason) return;
    // `vendors_guard` requires a non-empty `status_reason` for declined/suspended/blacklisted,
    // so both columns are written together here.
    const { error: updateError } = await supabase
      .from("vendors")
      .update({ status, decline_reason: reason, status_reason: reason })
      .eq("id", id);
    if (updateError) return toast.error(updateError.message);
    toast.success(`Vendor ${status}`);
    qc.invalidateQueries({ queryKey: ["admin-pending-vendors"] });
    qc.invalidateQueries({ queryKey: ["platform-analytics"] });
  }

  if (error) return <AdminPage title="Platform overview"><p className="text-destructive">Could not load analytics: {(error as Error).message}</p></AdminPage>;
  if (isLoading || !a) return <AdminPage title="Platform overview"><p className="text-muted-foreground">Loading platform metrics…</p></AdminPage>;

  const weekly = a.totals.confirmed_this_week;
  const target = a.north_star_target || 25;
  const progress = Math.min(100, Math.round((weekly / target) * 100));

  return (
    <AdminPage
      title="Platform overview"
      subtitle="Every registered couple, vendor, planner and naira that moves through 9Ja Wedding Planner."
      actions={<Link to="/admin/vendors" className="text-sm text-primary underline">Review verification queue <ArrowRight className="inline h-3.5 w-3.5" /></Link>}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Couples" value={a.totals.couples} note={`${a.totals.linked_couples} plans linked to a couple account`} />
        <Kpi label="Active wedding plans" value={a.totals.active_plans} note={`${a.totals.plans} plans all-time`} />
        <Kpi label="Approved vendors" value={a.totals.approved_vendors} note={`${a.totals.pending_vendors} pending · ${a.totals.planners} planners`} />
        <Kpi label="Gross booking value" value={compactNaira(a.totals.gmv)} note={`${naira(a.totals.received)} received · ${naira(Math.max(0, a.totals.gmv - a.totals.received))} outstanding`} tone="gold" />
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">North star · confirmed bookings this week</p>
          <p className="mt-1 font-display text-4xl font-semibold">{weekly}<span className="text-lg text-muted-foreground"> / {target}</span></p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-gradient-gold" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{progress}% of the weekly target</p>
        </div>
        <Kpi label="Confirmed bookings" value={a.totals.confirmed_bookings} note={`${a.totals.completed_bookings} completed · ${a.totals.bookings} requests all-time`} />
        <Kpi label="Today (Lagos)" value={a.totals.plan_edits_today} note={`plan edits · ${a.totals.ai_messages_today} AI questions`} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-border bg-card p-4 lg:col-span-2">
          <h2 className="font-semibold">Booking velocity · last 6 months</h2>
          <p className="mb-2 text-xs text-muted-foreground">Requests against confirmed bookings, month by month.</p>
          <TrendChart data={a.monthly} />
        </section>
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold">Weddings by tradition</h2>
          <p className="mb-2 text-xs text-muted-foreground">Wedding type recorded on each plan.</p>
          <BarBreakdown data={a.wedding_types} />
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold">Vendor supply by category</h2>
          <p className="mb-2 text-xs text-muted-foreground">Where the marketplace is deepest — and where it is thin.</p>
          <BarBreakdown data={a.categories} />
        </section>
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="font-semibold">Weddings by state</h2>
          <p className="mb-2 text-xs text-muted-foreground">Top states recorded on plans.</p>
          <BarBreakdown data={a.states} color="#8a5a2b" />
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Verification queue</h2>
            <p className="text-xs text-muted-foreground">Pending applications. Social-link auto-approval normally clears these in 40 seconds.</p>
          </div>
          <Link to="/admin/vendors" className="text-sm text-primary underline">Open vendor desk</Link>
        </div>
        {pending.data?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nothing pending. Every application is resolved.</p>}
        <div className="mt-3 divide-y divide-border">
          {pending.data?.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{v.business_name}</p>
                <p className="text-xs text-muted-foreground">{(v.categories ?? []).join(", ")} · {[v.city, v.state].filter(Boolean).join(", ") || "No location"} · joined {niceDate(v.created_at)}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                  {v.social_verified ? <><Clock className="h-3 w-3" /> Auto-approval scheduled</> : <><BadgeCheck className="h-3 w-3" /> Manual review</>}
                  {v.social_links?.[0] && <a href={v.social_links[0]} target="_blank" rel="noreferrer" className="ml-1 underline">social proof</a>}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => decide(v.id, "approved")}>Approve</Button>
                <Button size="sm" variant="outline" onClick={() => decide(v.id, "declined")}>Decline</Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </AdminPage>
  );
}
