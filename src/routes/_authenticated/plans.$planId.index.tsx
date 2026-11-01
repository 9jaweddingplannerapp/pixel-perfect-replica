import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePlan, usePlanRows } from "@/hooks/use-plan";
import { money } from "@/lib/ng";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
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
  if (!plan) return null;
  const actual = (budget.data ?? []).reduce((s, b) => s + Number(b.actual), 0);
  const paid = Number(plan.amount_paid) + (budget.data ?? []).reduce((s, b) => s + Number(b.paid), 0);
  const done = (tasks.data ?? []).filter((t) => t.done).length;
  const total = tasks.data?.length ?? 0;
  const headcount = (guests.data ?? []).reduce((s, g) => s + g.party_size, 0);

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
        <Stat label="Recorded spend" value={money(actual, plan.currency)} hint="Actual expenses you entered" />
        <Stat label="Paid (entered by you)" value={money(paid, plan.currency)} hint="Not independently verified" />
        <Stat label="Guests" value={`${headcount}`} hint={`Expected ${plan.guest_count ?? "—"}`} />
      </div>
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex justify-between text-sm"><span>Checklist progress</span><span>{done}/{total}</span></div>
        <Progress className="mt-2" value={total ? (done / total) * 100 : 0} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="gold"><Link to="/plans/$planId/ai" params={{ planId }}>Generate my AI wedding plan</Link></Button>
        <Button variant="outline" onClick={() => downloadPlanPackage(planId).catch((e) => toast.error(e.message))}>DOWNLOAD COMPLETE WEDDING PACKAGE</Button>
        <Button variant="ghost" onClick={toggleComplete}>{plan.status === "Completed" ? "Reopen plan" : "Mark complete"}</Button>
      </div>
    </div>
  );
}
