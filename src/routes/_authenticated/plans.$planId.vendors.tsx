import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePlan } from "@/hooks/use-plan";
import { VendorFilters, useCategories, type Filters } from "@/components/vendor-filters";
import { VendorCard, useVendorSearch } from "@/components/vendor-card";
import { VendorActions } from "@/components/vendor-actions";
import { ExternalVendorCard, ExternalVendorMailbox } from "@/components/external-vendor-mailbox";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty } from "@/components/page";
import { searchExternalVendors, type ExternalVendor } from "@/lib/external-directory";
import { INVITE_STATUS_LABEL, nextInviteStatuses, type InviteStatus } from "@/lib/external-invites";

export const Route = createFileRoute("/_authenticated/plans/$planId/vendors")({ component: PlanVendors });

function PlanVendors() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const { data: plan } = usePlan(planId);
  const [platformFilters, setPlatformFilters] = useState<Filters>({});
  const [externalFilters, setExternalFilters] = useState<Filters>({});
  const [mailboxVendor, setMailboxVendor] = useState<ExternalVendor | null>(null);
  const cats = useCategories();
  const search = useVendorSearch(platformFilters);
  const externalResults = searchExternalVendors(externalFilters);
  const saved = useQuery({
    queryKey: ["saved", planId],
    queryFn: async () => (await supabase.from("saved_vendors").select("id, vendors(*)").eq("plan_id", planId)).data ?? [],
  });
  const invites = useQuery({
    queryKey: ["external-invites", planId],
    queryFn: async () => (await supabase.from("external_vendor_invites").select("*").eq("plan_id", planId).order("created_at", { ascending: false })).data ?? [],
  });

  async function unsave(id: string) {
    await supabase.from("saved_vendors").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["saved", planId] });
  }

  async function setInviteStatus(id: string, status: InviteStatus) {
    const { error } = await supabase.from("external_vendor_invites").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Inquiry marked ${INVITE_STATUS_LABEL[status].toLowerCase()}`);
    qc.invalidateQueries({ queryKey: ["external-invites", planId] });
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="platform">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="platform">Platform Vendors</TabsTrigger>
          <TabsTrigger value="external">External Directory & Discovery</TabsTrigger>
        </TabsList>

        <TabsContent value="platform" className="space-y-8 pt-4">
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
            <div className="mt-3"><VendorFilters value={platformFilters} onChange={setPlatformFilters} categories={cats.data ?? []} /></div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {search.data?.map((v) => <VendorCard key={v.id} v={v}><VendorActions vendor={v} planId={planId} /></VendorCard>)}
            </div>
            {search.data?.length === 0 && <Empty title="No registered vendors match">Try widening your filters.</Empty>}
          </section>
        </TabsContent>

        <TabsContent value="external" className="space-y-5 pt-4">
          <div className="rounded-2xl border border-dashed border-gold/60 bg-secondary/40 p-4 text-sm text-muted-foreground">
            Vendors across Nigerian states who are not registered on 9Ja Wedding Planner yet. Cards are marked
            <strong> EXTERNAL RECOMMENDATION — NOT REGISTERED</strong>. Confirm their identity, references and bank details
            before paying anything.
          </div>

          {invites.data && invites.data.length > 0 && (
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="text-lg font-semibold">Mailbox dispatches</h2>
              <ul className="mt-2 divide-y divide-border text-sm">
                {invites.data.map((i) => {
                  const status = i.status as InviteStatus;
                  const options = nextInviteStatuses(status);
                  return (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <p className="font-medium">{i.vendor_name} · {i.category}</p>
                        <p className="text-xs text-muted-foreground">
                          {i.vendor_email} · {i.city ? `${i.city}, ` : ""}{i.state} · sent {new Date(i.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      {options.length > 0 ? (
                        <select
                          aria-label={`Update ${i.vendor_name} inquiry status`}
                          className="rounded-md border border-input bg-card px-2 py-1 text-xs"
                          value={status}
                          onChange={(e) => setInviteStatus(i.id, e.target.value as InviteStatus)}
                        >
                          <option value={status}>{INVITE_STATUS_LABEL[status]}</option>
                          {options.map((s) => <option key={s} value={s}>{INVITE_STATUS_LABEL[s]}</option>)}
                        </select>
                      ) : (
                        <span className="rounded-full bg-accent px-2 py-0.5 text-xs">{INVITE_STATUS_LABEL[status]}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <VendorFilters value={externalFilters} onChange={setExternalFilters} categories={cats.data ?? []} />
          <p className="text-sm text-muted-foreground">{externalResults.length} external listing{externalResults.length === 1 ? "" : "s"} match your filters.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {externalResults.map((v) => (
              <ExternalVendorCard key={v.id} vendor={v} onContact={() => setMailboxVendor(v)} />
            ))}
          </div>
          {externalResults.length === 0 && <Empty title="No external listings match">Try Lagos, Abuja or Port Harcourt with a different category.</Empty>}
        </TabsContent>
      </Tabs>

      {mailboxVendor && (
        <ExternalVendorMailbox
          key={mailboxVendor.id}
          vendor={mailboxVendor}
          plan={plan}
          planId={planId}
          categories={cats.data ?? []}
          open={!!mailboxVendor}
          onOpenChange={(open) => { if (!open) setMailboxVendor(null); }}
        />
      )}
    </div>
  );
}
