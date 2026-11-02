import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { VendorFilters, useCategories, type Filters } from "@/components/vendor-filters";
import { VendorCard, useVendorSearch } from "@/components/vendor-card";
import { VendorActions } from "@/components/vendor-actions";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/page";

export const Route = createFileRoute("/_authenticated/plans/$planId/vendors")({ component: PlanVendors });

function PlanVendors() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const [f, setF] = useState<Filters>({});
  const cats = useCategories();
  const search = useVendorSearch(f);
  const saved = useQuery({
    queryKey: ["saved", planId],
    queryFn: async () => (await supabase.from("saved_vendors").select("id, vendors(*)").eq("plan_id", planId)).data ?? [],
  });

  async function unsave(id: string) {
    await supabase.from("saved_vendors").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["saved", planId] });
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-semibold">Saved vendors</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {saved.data?.map((s) => s.vendors && (
            <VendorCard key={s.id} v={s.vendors}>
              <VendorActions vendor={s.vendors} planId={planId} />
              <Button variant="ghost" size="sm" onClick={() => unsave(s.id)}>Remove</Button>
            </VendorCard>
          ))}
        </div>
        {saved.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No saved vendors yet.</p>}
      </section>
      <section>
        <h2 className="text-2xl font-semibold">Find registered vendors</h2>
        <div className="mt-3"><VendorFilters value={f} onChange={setF} categories={cats.data ?? []} /></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {search.data?.map((v) => <VendorCard key={v.id} v={v}><VendorActions vendor={v} planId={planId} /></VendorCard>)}
        </div>
        {search.data?.length === 0 && <Empty title="No registered vendors match">Try widening your filters.</Empty>}
      </section>
    </div>
  );
}
