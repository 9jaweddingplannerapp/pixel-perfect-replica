import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { ProPill } from "@/components/pro-pill";
import { niceDate } from "@/lib/ng";
import { PLANNER_CATEGORY } from "@/lib/planner";
import { proTierFor, useVendorProTiers } from "@/lib/pro-vendors";
import { vendorPhone, VENDOR_CONTACT_SELECT } from "@/lib/vendor-contact";

export const Route = createFileRoute("/_authenticated/admin/planners")({
  component: PlannerHub,
});

function PlannerHub() {
  const planners = useQuery({
    queryKey: ["admin-planners"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendors")
        .select(`id, user_id, business_name, status, city, state, cac_number, years_experience, planning_packages, social_links, ${VENDOR_CONTACT_SELECT}`)
        .contains("categories", [PLANNER_CATEGORY])
        .order("business_name");
      if (error) throw error;
      return data;
    },
  });

  const proTiers = useVendorProTiers();

  const plans = useQuery({
    queryKey: ["admin-planner-plans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wedding_plans")
        .select("id, couple_names, planner_id, couple_user_id, handoff_code, handoff_expires_at, status, wedding_date")
        .not("planner_id", "is", null);
      if (error) throw error;
      return data;
    },
  });

  const plansFor = (plannerId: string) => (plans.data ?? []).filter((p) => p.planner_id === plannerId);
  const unclaimed = (plans.data ?? []).filter((p) => !p.couple_user_id);

  return (
    <AdminPage
      title="Event planners"
      subtitle="Certified planners, their client workload, and plans still waiting for the couple to claim their access code."
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Planners</p>
          <p className="font-display text-3xl font-semibold">{planners.data?.length ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Client plans managed</p>
          <p className="font-display text-3xl font-semibold">{plans.data?.length ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Unclaimed handover links</p>
          <p className="font-display text-3xl font-semibold">{unclaimed.length}</p>
        </div>
      </div>

      {planners.isLoading && <p className="text-muted-foreground">Loading planners…</p>}
      {planners.data?.length === 0 && <p className="text-muted-foreground">No Event Planner accounts yet.</p>}

      <div className="space-y-3">
        {planners.data?.map((p) => {
          const clientPlans = plansFor(p.id);
          const pendingClaims = clientPlans.filter((plan) => !plan.couple_user_id);
          const pro = proTierFor(proTiers.data, p.user_id);
          return (
            <div key={p.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-xl">{p.business_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {[p.city, p.state].filter(Boolean).join(", ") || "No location"} · {vendorPhone(p) ?? "No phone"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    CAC {p.cac_number ?? "not provided"} · {p.years_experience ?? "?"} years · {p.status}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {pro && <ProPill pro={pro} boosted={p.status === "approved"} />}
                  <span className="rounded-full bg-accent px-2 py-0.5 text-xs">{clientPlans.length} client plans</span>
                </div>
              </div>
              {!!p.planning_packages?.length && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.planning_packages.map((pkg) => <span key={pkg} className="rounded-full border border-border px-2 py-0.5 text-[11px]">{pkg}</span>)}
                </div>
              )}
              {clientPlans.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm">
                  {clientPlans.map((plan) => (
                    <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-1.5">
                      <span>{plan.couple_names} <span className="text-xs text-muted-foreground">· {niceDate(plan.wedding_date)} · {plan.status}</span></span>
                      <span className={`text-xs ${plan.couple_user_id ? "text-muted-foreground" : "text-gold"}`}>
                        {plan.couple_user_id ? "Couple linked" : plan.handoff_code ? `Code ${plan.handoff_code} unclaimed` : "No handover code yet"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {pendingClaims.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {pendingClaims.length} plan{pendingClaims.length === 1 ? "" : "s"} without a linked couple account. The planner can
                  issue or reissue a code from their Client Wedding Plans tab.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </AdminPage>
  );
}
