import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PlanForm, emptyPlan, toRow } from "@/components/plan-form";
import { useAuth } from "@/hooks/use-auth";
import { seedBudgetItems } from "@/lib/budget";
import { traditionById } from "@/lib/traditions";

export const Route = createFileRoute("/_authenticated/plans/new")({
  validateSearch: (search: Record<string, unknown>): { client?: boolean; tradition?: string } => ({
    client: search.client === true || search.client === "1",
    tradition: typeof search.tradition === "string" ? search.tradition : undefined,
  }),
  head: () => ({ meta: [{ title: "New wedding plan — 9Ja Wedding Planner" }, { name: "description", content: "Create a wedding plan." }, { property: "og:title", content: "New wedding plan" }, { property: "og:description", content: "Create a wedding plan." }] }),
  component: NewPlan,
});

function NewPlan() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { client, tradition: traditionId } = Route.useSearch();
  const tradition = traditionById(traditionId);
  const initial = tradition
    ? { ...emptyPlan, wedding_type: tradition.weddingType, cultural_requirements: tradition.requirements }
    : emptyPlan;

  const planner = useQuery({
    queryKey: ["planner-vendor", user?.id],
    enabled: !!user && client,
    queryFn: async () => (await supabase.from("vendors").select("id, business_name, categories").eq("user_id", user!.id).maybeSingle()).data,
  });
  const plannerId = planner.data?.categories.includes("Event Planner") ? planner.data.id : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Link to={client ? "/vendor" : "/plans"} className="text-sm text-primary underline">
        ← {client ? "Vendor dashboard" : "My Wedding Plans"}
      </Link>
      <h1 className="mt-2 text-4xl font-semibold">{client ? "Create a plan for a client" : "Create a wedding plan"}</h1>
      {plannerId && (
        <p className="mt-2 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          You are creating this plan as <strong>{planner.data?.business_name}</strong>. It will be assigned to you as the Event
          Planner, and the couple can be given access to manage it with you.
        </p>
      )}
      {tradition && (
        <p className="mt-2 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm">
          <strong>{tradition.label} starter:</strong> {tradition.requirements} Choose your own date and budget below — every
          detail can be edited later.
        </p>
      )}
      {client && !plannerId && !planner.isLoading && (
        <p className="mt-2 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Only vendors in the <strong>Event Planner</strong> category can create client plans. This plan will be created under
          your own account instead.
        </p>
      )}
      <div className="mt-6 rounded-2xl border border-border bg-card p-6">
        <PlanForm
          initial={initial}
          submitLabel={client ? "Create client plan" : "Create plan"}
          onSubmit={async (f) => {
            if (!user) return;
            const { data, error } = await supabase
              .from("wedding_plans")
              .insert({ ...toRow(f), user_id: user.id, ...(plannerId ? { planner_id: plannerId } : {}) })
              .select("id")
              .single();
            if (error) {
              toast.error(error.message);
              return;
            }

            const seeded = seedBudgetItems(f.wedding_type, Number(f.total_budget || 0));
            const { error: budgetError } = await supabase
              .from("budget_items")
              .insert(seeded.map((item) => ({ category: item.category, description: item.description, estimated: item.estimated, plan_id: data.id })));
            if (budgetError) {
              toast.error(`Plan created, but the budget starter could not be added: ${budgetError.message}`);
            } else {
              toast.success("Wedding plan created with a Nigerian budget starter");
            }
            navigate({ to: "/plans/$planId", params: { planId: data.id } });
          }}
        />
        <p className="mt-3 text-xs text-muted-foreground">
          We add Nigerian budget line items calculated from your total budget — catering, venue, attire, photography, decor,
          entertainment, traditional rites and an emergency fund. You can edit or delete any of them.
        </p>
      </div>
    </div>
  );
}
