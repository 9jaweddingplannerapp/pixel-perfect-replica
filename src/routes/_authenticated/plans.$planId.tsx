import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { usePlan, usePlanRows } from "@/hooks/use-plan";
import { PlanChipNav, PlanSideNav } from "@/components/dashboard-shell";
import { budgetTotals } from "@/lib/budget";
import { daysUntil, money, niceDate } from "@/lib/ng";
import { Progress } from "@/components/ui/progress";

export const Route = createFileRoute("/_authenticated/plans/$planId")({
  head: () => ({ meta: [{ title: "Wedding plan — 9Ja Wedding Planner" }, { name: "description", content: "Your wedding workspace." }, { property: "og:title", content: "Wedding plan" }, { property: "og:description", content: "Your wedding workspace." }] }),
  component: PlanLayout,
});

function PlanLayout() {
  const { planId } = Route.useParams();
  const { data: plan, isLoading } = usePlan(planId);
  const tasks = usePlanRows("tasks", planId);
  const budget = usePlanRows("budget_items", planId);

  if (isLoading) return <p className="p-8 text-muted-foreground">Loading plan…</p>;
  if (!plan) return <p className="p-8">This wedding plan doesn't exist or isn't yours.</p>;

  const days = daysUntil(plan.wedding_date);
  const done = (tasks.data ?? []).filter((t) => t.done).length;
  const totalTasks = tasks.data?.length ?? 0;
  const totals = budgetTotals(budget.data ?? [], Number(plan.total_budget));
  const paid = Number(plan.amount_paid) + totals.paid;
  const paidPercent = Number(plan.total_budget) > 0 ? Math.min(100, Math.round((paid / Number(plan.total_budget)) * 100)) : 0;

  return (
    <div>
      <div className="bg-gradient-emerald text-primary-foreground">
        <div className="mx-auto max-w-7xl px-4 pb-5 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <Link to="/plans" className="text-[11px] uppercase tracking-[0.2em] text-gold">← All wedding plans</Link>
              <h1 className="mt-1 truncate font-display text-3xl font-semibold md:text-4xl">{plan.couple_names}</h1>
              <p className="text-sm opacity-85">
                {plan.hashtag ? (plan.hashtag.startsWith("#") ? plan.hashtag : `#${plan.hashtag}`) : "No hashtag"} · {niceDate(plan.wedding_date)} · {plan.wedding_type} · {plan.status}
              </p>
            </div>
            <div className="rounded-2xl border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-3 text-center">
              <p className="text-[10px] uppercase tracking-[0.2em] text-gold">Countdown</p>
              <p className="font-display text-3xl font-semibold">
                {days === null ? "—" : days > 0 ? days : days === 0 ? "Today" : `${Math.abs(days)} ago`}
              </p>
              <p className="text-xs opacity-80">{days === null ? "Date not set" : days > 0 ? "days to go" : days === 0 ? "Congratulations!" : "days since"}</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-primary-foreground/10 px-3 py-2">
              <div className="flex justify-between text-xs"><span>Checklist</span><span>{done}/{totalTasks} done</span></div>
              <Progress className="mt-1.5 h-2 bg-primary-foreground/20" value={totalTasks ? (done / totalTasks) * 100 : 0} />
            </div>
            <div className="rounded-xl bg-primary-foreground/10 px-3 py-2">
              <div className="flex justify-between text-xs"><span>Budget paid</span><span>{money(paid, plan.currency)} of {money(plan.total_budget, plan.currency)} · {paidPercent}%</span></div>
              <Progress className="mt-1.5 h-2 bg-primary-foreground/20" value={paidPercent} />
            </div>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24"><PlanSideNav planId={planId} /></div>
          </aside>
          <div className="min-w-0">
            <div className="mb-4 lg:hidden"><PlanChipNav planId={planId} /></div>
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
