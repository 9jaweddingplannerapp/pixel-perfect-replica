import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, MapPin, Plus, Sparkles, Ticket } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useShellPlans } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { daysUntil, money, niceDate } from "@/lib/ng";
import { budgetTotals } from "@/lib/budget";
import { TRADITIONS } from "@/lib/traditions";
import { useAuth } from "@/hooks/use-auth";
import { PricingPanel } from "@/components/entitlements";

export const Route = createFileRoute("/_authenticated/plans/")({
  head: () => ({ meta: [{ title: "My Wedding Plans — 9Ja Wedding Planner" }, { name: "description", content: "Your wedding plans." }, { property: "og:title", content: "My Wedding Plans" }, { property: "og:description", content: "Your wedding plans." }] }),
  component: Plans,
});

/** Planner handover redemption. The same form is used on the empty state and in the header dialog. */
function RedeemForm({ compact }: { compact?: boolean }) {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  return (
    <form
      className={compact ? "flex gap-2" : "mt-4 flex flex-col gap-2 sm:flex-row"}
      onSubmit={(e) => {
        e.preventDefault();
        const clean = code.trim().replace(/^.*\/claim\//, "");
        if (!clean) return;
        navigate({ to: "/claim/$code", params: { code: clean } });
      }}
    >
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Paste your planner code or handover link"
        className={compact ? "h-9" : ""}
        aria-label="Planner handover code"
      />
      <Button type="submit" variant={compact ? "outline" : "default"} size={compact ? "sm" : "default"} disabled={!code.trim()}>
        <Ticket className="h-4 w-4" /> Redeem code
      </Button>
    </form>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-2xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Plans() {
  const { user } = useAuth();
  const plans = useShellPlans();
  const tasks = useQuery({
    queryKey: ["hub-tasks"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select("plan_id, done");
      if (error) throw error;
      return data;
    },
  });
  const budget = useQuery({
    queryKey: ["hub-budget"],
    queryFn: async () => {
      const { data, error } = await supabase.from("budget_items").select("plan_id, estimated, actual, paid");
      if (error) throw error;
      return data;
    },
  });

  const rows = useMemo(() => {
    const list = plans.data ?? [];
    return list.map((p) => {
      const myTasks = (tasks.data ?? []).filter((t) => t.plan_id === p.id);
      const done = myTasks.filter((t) => t.done).length;
      const items = (budget.data ?? []).filter((b) => b.plan_id === p.id);
      const totals = budgetTotals(items, Number(p.total_budget));
      const paid = Number(p.amount_paid) + totals.paid;
      return {
        plan: p,
        days: daysUntil(p.wedding_date),
        checklist: { done, total: myTasks.length, percent: myTasks.length ? Math.round((done / myTasks.length) * 100) : 0 },
        budget: { paid, total: Number(p.total_budget), percent: Number(p.total_budget) > 0 ? Math.min(100, Math.round((paid / Number(p.total_budget)) * 100)) : 0 },
      };
    });
  }, [plans.data, tasks.data, budget.data]);

  const next = rows.filter((r) => r.days !== null && r.days >= 0).sort((a, b) => (a.days ?? 0) - (b.days ?? 0))[0];
  const combinedBudget = rows.reduce((s, r) => s + r.budget.total, 0);
  const combinedPaid = rows.reduce((s, r) => s + r.budget.paid, 0);
  const empty = !!plans.data && plans.data.length === 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Workspace</p>
          <h1 className="font-display text-3xl font-semibold md:text-4xl">MY WEDDING PLANS</h1>
          <p className="text-sm text-muted-foreground">Welcome back{user?.email ? `, ${user.email.split("@")[0]}` : ""} — everything for your wedding lives here.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild><Button variant="outline"><Ticket className="h-4 w-4" /> Redeem planner code</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Redeem a planner handover code</DialogTitle>
                <DialogDescription>
                  Your Event Planner shares a single-use code or link. Redeem it here to manage the plan on your own account —
                  you keep full access alongside them.
                </DialogDescription>
              </DialogHeader>
              <RedeemForm compact />
            </DialogContent>
          </Dialog>
          <Button asChild><Link to="/plans/new"><Plus /> New plan</Link></Button>
        </div>
      </div>

      {!empty && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Wedding plans" value={String(rows.length)} hint={rows.length > 1 ? "Switch between them from the header" : "One wedding in the workspace"} />
          <Stat label="Next wedding" value={next ? `${next.days} days` : "—"} hint={next ? next.plan.couple_names : "Add a wedding date"} />
          <Stat label="Combined budget" value={money(combinedBudget, rows[0]?.plan.currency ?? "NGN")} />
          <Stat label="Recorded as paid" value={money(combinedPaid, rows[0]?.plan.currency ?? "NGN")} hint="Payments you entered" />
        </div>
      )}

      <div className="mt-6">
        <PricingPanel audience="couple" />
      </div>

      {empty ? (
        <div className="mt-8 space-y-6 rounded-3xl border border-dashed border-border bg-card/60 p-6 sm:p-8">
          <div className="text-center">
            <p className="font-display text-2xl font-semibold">No wedding plans yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Start from a Nigerian tradition template, or redeem the code your Event Planner sent you.
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">Start from a tradition</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {TRADITIONS.map((t) => (
                <Link
                  key={t.id}
                  to="/plans/new"
                  search={{ tradition: t.id }}
                  className="group rounded-2xl border border-border bg-background p-4 hover:border-gold"
                >
                  <p className="font-display text-lg font-semibold group-hover:text-primary">{t.label}</p>
                  <p className="text-xs text-muted-foreground">{t.blurb}</p>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs text-gold">
                    Use this starter <ArrowRight className="h-3 w-3" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
          <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">Your Event Planner made the plan?</p>
              <p className="text-xs text-muted-foreground">Paste the handover code or link they sent you.</p>
              <RedeemForm />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">Or start from scratch</p>
              <p className="text-xs text-muted-foreground">
                We seed a Nigerian budget split, checklist and day-of timeline once your plan exists.
              </p>
              <Button asChild className="mt-3" variant="gold"><Link to="/plans/new"><Sparkles className="h-4 w-4" /> Create my first plan</Link></Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {plans.isLoading && <p className="text-muted-foreground">Loading…</p>}
          {rows.map(({ plan: p, days, checklist, budget: b }) => (
            <Link
              key={p.id}
              to="/plans/$planId"
              params={{ planId: p.id }}
              className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-elegant transition-colors hover:border-gold"
            >
              <div className="bg-gradient-emerald px-5 py-5 text-primary-foreground">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-display text-2xl font-semibold group-hover:text-gold">{p.couple_names}</p>
                    {p.hashtag && <p className="text-sm text-gold">{p.hashtag.startsWith("#") ? p.hashtag : `#${p.hashtag}`}</p>}
                  </div>
                  <span className="shrink-0 rounded-full bg-primary-foreground/15 px-2 py-0.5 text-[10px] uppercase tracking-wider">
                    {days !== null && days >= 0 ? `${days}d to go` : p.status}
                  </span>
                </div>
                <p className="mt-2 text-xs opacity-85">{p.wedding_type} · {p.status}</p>
              </div>
              <div className="flex flex-1 flex-col gap-3 px-5 py-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{niceDate(p.wedding_date)}</span>
                  <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{([p.city, p.state].filter(Boolean).join(", ")) || "Location not set"}</span>
                </div>
                <div>
                  <div className="flex justify-between text-xs"><span className="text-muted-foreground">Checklist</span><span>{checklist.done}/{checklist.total}</span></div>
                  <Progress className="mt-1 h-1.5" value={checklist.percent} />
                </div>
                <div>
                  <div className="flex justify-between text-xs"><span className="text-muted-foreground">Budget paid</span><span>{money(b.paid, p.currency)} / {money(b.total, p.currency)}</span></div>
                  <Progress className="mt-1 h-1.5" value={b.percent} />
                </div>
                <span className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-gold">
                  Open workspace <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
