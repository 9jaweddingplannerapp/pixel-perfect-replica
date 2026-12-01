import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { Input } from "@/components/ui/input";
import { naira } from "@/lib/admin";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/admin/weddings")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => ({
    q: typeof search.q === "string" ? search.q : undefined,
  }),
  component: WeddingRegistry,
});

function WeddingRegistry() {
  const { q } = Route.useSearch();
  const navigate = useNavigate();

  const plans = useQuery({
    queryKey: ["admin-plans", q],
    queryFn: async () => {
      let query = supabase
        .from("wedding_plans")
        .select("*, vendors!wedding_plans_planner_id_fkey(business_name)")
        .order("wedding_date", { ascending: true, nullsFirst: false })
        .limit(200);
      if (q) query = query.or(`couple_names.ilike.%${q.replace(/[,()%]/g, " ")}%,hashtag.ilike.%${q.replace(/[,()%]/g, " ")}%`);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const active = plans.data?.filter((p) => p.status !== "Completed") ?? [];
  const linked = plans.data?.filter((p) => p.couple_user_id).length ?? 0;
  const budget = plans.data?.reduce((sum, p) => sum + Number(p.total_budget ?? 0), 0) ?? 0;

  return (
    <AdminPage
      title="Wedding registry"
      subtitle="Every plan on the platform, its couple, tradition, date, budget and the planner managing it."
      actions={
        <Input
          defaultValue={q ?? ""}
          placeholder="Search couple or hashtag"
          className="w-56"
          onKeyDown={(e) => {
            if (e.key === "Enter") navigate({ to: "/admin/weddings", search: { q: (e.target as HTMLInputElement).value || undefined } });
          }}
        />
      }
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Plans shown</p><p className="font-display text-3xl font-semibold">{plans.data?.length ?? 0}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Active</p><p className="font-display text-3xl font-semibold">{active.length}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Couple accounts linked</p><p className="font-display text-3xl font-semibold">{linked}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Combined budget</p><p className="font-display text-3xl font-semibold">{naira(budget)}</p></div>
      </div>

      {plans.isLoading && <p className="text-muted-foreground">Loading weddings…</p>}
      {plans.data?.length === 0 && <p className="text-muted-foreground">No plans match.</p>}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        {!!plans.data?.length && (
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Couple</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2">Planner</th>
                <th className="px-3 py-2 text-right">Budget</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {plans.data.map((p) => {
                const planner = Array.isArray(p.vendors) ? p.vendors[0] : p.vendors;
                return (
                <tr key={p.id}>
                  <td className="px-3 py-2">
                    <span className="font-medium">{p.couple_names}</span>
                    {p.hashtag && <span className="block text-xs text-muted-foreground">{p.hashtag}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{niceDate(p.wedding_date)}</td>
                  <td className="px-3 py-2">{p.wedding_type}</td>
                  <td className="px-3 py-2">{p.status}</td>
                  <td className="px-3 py-2">{[p.city, p.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-3 py-2">
                    {planner?.business_name ?? "—"}
                    {p.couple_user_id && <span className="block text-[11px] text-muted-foreground">couple linked</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{naira(Number(p.total_budget ?? 0))}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </AdminPage>
  );
}
