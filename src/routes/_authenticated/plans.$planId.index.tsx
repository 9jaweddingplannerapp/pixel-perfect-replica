import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePlan, usePlanRows } from "@/hooks/use-plan";
import { money } from "@/lib/ng";
import { budgetTotals, paymentState } from "@/lib/budget";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { PaymentBadge, PaymentTracker } from "@/components/payment-tracker";
import { downloadPlanPackage } from "@/lib/package";

export const Route = createFileRoute("/_authenticated/plans/$planId/")({ component: Overview });

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Overview() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const { data: plan } = usePlan(planId);
  const budget = usePlanRows("budget_items", planId);
  const tasks = usePlanRows("tasks", planId);
  const guests = usePlanRows("guests", planId);
  const payments = useQuery({
    queryKey: ["plan-payments", planId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("id, service, agreed_fee, amount_received, vendors!bookings_vendor_id_fkey(business_name)")
        .eq("plan_id", planId);
      if (error) throw error;
      return data as unknown as {
        id: string;
        service: string;
        agreed_fee: number | null;
        amount_received: number;
        vendors: { business_name: string } | null;
      }[];
    },
  });
  if (!plan) return null;

  const totals = budgetTotals(budget.data ?? [], Number(plan.total_budget));
  const paid = Number(plan.amount_paid) + totals.paid;
  const done = (tasks.data ?? []).filter((t) => t.done).length;
  const total = tasks.data?.length ?? 0;
  const headcount = (guests.data ?? []).reduce((s, g) => s + g.party_size, 0);
  const paymentRows = (payments.data ?? []).map((b) => ({
    id: b.id,
    label: b.vendors?.business_name ?? "Vendor",
    detail: b.service,
    agreed: Number(b.agreed_fee ?? 0),
    received: Number(b.amount_received ?? 0),
  }));
  const overall = paymentState(Number(plan.total_budget), paid);

  async function toggleComplete() {
    const status = plan!.status === "Completed" ? "Planning" : "Completed";
    const { error } = await supabase.from("wedding_plans").update({ status }).eq("id", planId);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["plan", planId] });
    toast.success(status === "Completed" ? "Marked as complete" : "Reopened");
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total budget" value={money(plan.total_budget, plan.currency)} />
        <Stat label="Recorded spend" value={money(totals.actual, plan.currency)} hint="Actual expenses you entered" />
        <Stat label="Paid (entered by you)" value={money(paid, plan.currency)} hint="Not independently verified" />
        <Stat label="Guests" value={`${headcount}`} hint={`Expected ${plan.guest_count ?? "—"}`} />
      </div>
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex justify-between text-sm"><span>Checklist progress</span><span>{done}/{total}</span></div>
        <Progress className="mt-2" value={total ? (done / total) * 100 : 0} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Wedding budget payments</p>
            <PaymentBadge agreed={Number(plan.total_budget)} received={paid} />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold">{money(paid, plan.currency)}</p>
          <p className="text-sm text-muted-foreground">paid of {money(plan.total_budget, plan.currency)}</p>
          <Progress className="mt-3" value={Number(plan.total_budget) > 0 ? Math.min(100, (paid / Number(plan.total_budget)) * 100) : 0} />
          <p className="mt-2 text-xs text-muted-foreground">Overall status: {overall}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><Link to="/plans/$planId/budget" params={{ planId }}>Open budget</Link></Button>
            <Button asChild variant="ghost" size="sm"><Link to="/plans/$planId/bookings" params={{ planId }}>Manage bookings</Link></Button>
          </div>
        </div>
        <PaymentTracker
          title="Vendor payments"
          rows={paymentRows}
          currency={plan.currency}
          empty="No vendor fees recorded yet. Agree a fee with a vendor to track it here."
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="gold"><Link to="/plans/$planId/ai" params={{ planId }}>Generate my AI wedding plan</Link></Button>
        <Button variant="outline" onClick={() => downloadPlanPackage(planId).catch((e) => toast.error(e.message))}>DOWNLOAD COMPLETE WEDDING PACKAGE</Button>
        <Button variant="ghost" onClick={toggleComplete}>{plan.status === "Completed" ? "Reopen plan" : "Mark complete"}</Button>
      </div>
    </div>
  );
}
