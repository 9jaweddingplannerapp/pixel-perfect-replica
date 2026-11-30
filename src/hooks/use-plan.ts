import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Plan = Database["public"]["Tables"]["wedding_plans"]["Row"];

export function usePlan(planId: string) {
  return useQuery({
    queryKey: ["plan", planId],
    queryFn: async () => {
      const { data, error } = await supabase.from("wedding_plans").select("*").eq("id", planId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

type PlanTable =
  | "budget_items"
  | "tasks"
  | "guests"
  | "team_members"
  | "plan_timeline"
  | "aso_ebi_packages";

export function usePlanRows<T extends PlanTable>(table: T, planId: string, order = "created_at") {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any;
  const qc = useQueryClient();
  const key = [table, planId];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await sb.from(table).select("*").eq("plan_id", planId).order(order as never);
      if (error) throw error;
      return data as Database["public"]["Tables"][T]["Row"][];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  return {
    ...q,
    add: async (row: Omit<Database["public"]["Tables"][T]["Insert"], "plan_id">) => {
      const { error } = await sb.from(table).insert({ ...row, plan_id: planId } as never);
      if (error) { toast.error(error.message); return false; }
      refresh(); return true;
    },
    update: async (id: string, patch: Database["public"]["Tables"][T]["Update"]) => {
      const { error } = await sb.from(table).update(patch as never).eq("id", id);
      if (error) { toast.error(error.message); return false; }
      refresh(); return true;
    },
    remove: async (id: string) => {
      const { error } = await sb.from(table).delete().eq("id", id);
      if (error) { toast.error(error.message); return false; }
      refresh(); return true;
    },
  };
}
