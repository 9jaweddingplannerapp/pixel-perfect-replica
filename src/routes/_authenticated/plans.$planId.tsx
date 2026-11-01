import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { usePlan } from "@/hooks/use-plan";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/plans/$planId")({
  head: () => ({ meta: [{ title: "Wedding plan — 9Ja Wedding Planner" }, { name: "description", content: "Your wedding workspace." }, { property: "og:title", content: "Wedding plan" }, { property: "og:description", content: "Your wedding workspace." }] }),
  component: PlanLayout,
});

const tabs = [
  { to: "/plans/$planId", label: "Overview", exact: true },
  { to: "/plans/$planId/ai", label: "AI Wedding Plan" },
  { to: "/plans/$planId/budget", label: "Budget" },
  { to: "/plans/$planId/vendors", label: "Vendors" },
  { to: "/plans/$planId/bookings", label: "Bookings" },
  { to: "/plans/$planId/checklist", label: "Checklist" },
  { to: "/plans/$planId/guests", label: "Guests" },
  { to: "/plans/$planId/team", label: "Wedding Team" },
  { to: "/plans/$planId/edit", label: "Edit Plan" },
] as const;

function PlanLayout() {
  const { planId } = Route.useParams();
  const { data: plan, isLoading } = usePlan(planId);
  if (isLoading) return <p className="p-8 text-muted-foreground">Loading plan…</p>;
  if (!plan) return <p className="p-8">This wedding plan doesn't exist or isn't yours.</p>;
  return (
    <div>
      <div className="bg-gradient-emerald text-primary-foreground">
        <div className="mx-auto max-w-6xl px-4 pt-6 pb-4">
          <Link to="/plans" className="text-xs text-gold underline">← MY WEDDING PLANS</Link>
          <h1 className="mt-1 text-3xl font-semibold md:text-4xl">{plan.couple_names}</h1>
          <p className="text-sm opacity-80">{plan.hashtag} · {niceDate(plan.wedding_date)} · {plan.wedding_type} · {plan.status}</p>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-3">
          {tabs.map((t) => (
            <Link key={t.to} to={t.to} params={{ planId }} activeOptions={{ exact: "exact" in t }}
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm opacity-80 hover:opacity-100"
              activeProps={{ className: "bg-gold text-gold-foreground opacity-100 font-semibold" }}>
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-8"><Outlet /></div>
    </div>
  );
}
