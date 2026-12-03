import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePlan } from "@/hooks/use-plan";
import { PlanForm, toRow, type PlanInput } from "@/components/plan-form";
import { DailyUsageMeter } from "@/components/daily-usage";
import { useMyEntitlements } from "@/components/entitlements";
import { hasCouplePass } from "@/lib/entitlements";
import { DAILY_PLAN_EDITS, parseUsage } from "@/lib/usage";

export const Route = createFileRoute("/_authenticated/plans/$planId/edit")({ component: Edit });

function Edit() {
  const { planId } = Route.useParams();
  const { data: p } = usePlan(planId);
  const qc = useQueryClient();
  const navigate = useNavigate();
  // A live Wedding Pass removes the daily cap in the database; the meter says so too.
  const entitlements = useMyEntitlements();
  const unlimited = hasCouplePass(entitlements.data);
  const usage = useQuery({
    queryKey: ["usage", planId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_usage_today", { _plan: planId });
      if (error) throw error;
      return parseUsage(data);
    },
  });
  if (!p) return null;
  const initial: PlanInput = {
    couple_names: p.couple_names, hashtag: p.hashtag ?? "", wedding_type: p.wedding_type, wedding_date: p.wedding_date ?? "",
    city: p.city ?? "", state: p.state ?? "Lagos", venue: p.venue ?? "", guest_count: String(p.guest_count ?? ""),
    total_budget: String(p.total_budget), currency: p.currency, amount_paid: String(p.amount_paid),
    cultural_requirements: p.cultural_requirements ?? "", priorities: p.priorities ?? "", notes: p.notes ?? "",
  };
  return (
    <div className="max-w-2xl space-y-4">
      {usage.data && <DailyUsageMeter used={usage.data.edits} limit={DAILY_PLAN_EDITS} noun="edits" unlimited={unlimited} />}
      <div className="rounded-2xl border border-border bg-card p-6">
        <PlanForm initial={initial} submitLabel="Save changes" onSubmit={async (f) => {
          const { error } = await supabase.from("wedding_plans").update(toRow(f)).eq("id", planId);
          if (error) { toast.error(error.message); return; }
          qc.invalidateQueries({ queryKey: ["plan", planId] });
          qc.invalidateQueries({ queryKey: ["usage", planId] });
          toast.success("Plan updated");
          navigate({ to: "/plans/$planId", params: { planId } });
        }} />
      </div>
      <p className="text-xs text-muted-foreground">Plan details can be changed up to 10 times a day. Status changes such as marking the plan complete do not count.</p>
    </div>
  );
}
