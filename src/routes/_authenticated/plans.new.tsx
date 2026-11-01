import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PlanForm, emptyPlan, toRow } from "@/components/plan-form";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/plans/new")({
  head: () => ({ meta: [{ title: "New wedding plan — 9Ja Wedding Planner" }, { name: "description", content: "Create a wedding plan." }, { property: "og:title", content: "New wedding plan" }, { property: "og:description", content: "Create a wedding plan." }] }),
  component: NewPlan,
});

function NewPlan() {
  const navigate = useNavigate();
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Link to="/plans" className="text-sm text-primary underline">← My Wedding Plans</Link>
      <h1 className="mt-2 text-4xl font-semibold">Create a wedding plan</h1>
      <div className="mt-6 rounded-2xl border border-border bg-card p-6">
        <PlanForm initial={emptyPlan} submitLabel="Create plan" onSubmit={async (f) => {
          if (!user) return;
          const { data, error } = await supabase.from("wedding_plans").insert({ ...toRow(f), user_id: user.id }).select("id").single();
          if (error) { toast.error(error.message); return; }
          toast.success("Wedding plan created");
          navigate({ to: "/plans/$planId", params: { planId: data.id } });
        }} />
      </div>
    </div>
  );
}
