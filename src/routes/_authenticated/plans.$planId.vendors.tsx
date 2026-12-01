import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePlan } from "@/hooks/use-plan";
import { VendorFilters, useCategories, type Filters } from "@/components/vendor-filters";
import { VendorCard, useVendorRatings, useVendorSearch } from "@/components/vendor-card";
import { VendorActions } from "@/components/vendor-actions";
import { ExternalVendorCard, ExternalVendorMailbox } from "@/components/external-vendor-mailbox";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty } from "@/components/page";
import { searchExternalVendors, type ExternalVendor } from "@/lib/external-directory";
import { emptySearchHint } from "@/lib/vendor-search";
import { INVITE_STATUS_LABEL, nextInviteStatuses, type InviteStatus } from "@/lib/external-invites";
import { inviteUrl } from "@/lib/invite-links";
import { ConvertInviteDialog } from "@/components/invite-booking-dialog";
import { money } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/plans/$planId/vendors")({ component: PlanVendors });

function PlanVendors() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const { data: plan } = usePlan(planId);
  const [filters, setFilters] = useState<Filters>({});
  const [autoLocation, setAutoLocation] = useState(true);
  const [mailboxVendor, setMailboxVendor] = useState<ExternalVendor | null>(null);
  const cats = useCategories();
  const search = useVendorSearch(filters);
  const externalResults = searchExternalVendors(filters);

  // The plan's own wedding location is the sensible starting point for vendor search.
  useEffect(() => {
    if (!plan || !autoLocation) return;
    if (!plan.state && !plan.city) return;
    setFilters((current) => (current.state || current.city ? current : { ...current, state: plan.state ?? undefined, city: plan.city ?? undefined }));
  }, [plan, autoLocation]);

  const planLocation = plan ? [plan.city, plan.state].filter(Boolean).join(", ") : "";
  function showAllNigeria() {
    setAutoLocation(false);
    setFilters((current) => ({ ...current, state: undefined, city: undefined }));
  }
  function matchPlanLocation() {
    setAutoLocation(true);
    setFilters((current) => ({ ...current, state: plan?.state ?? undefined, city: plan?.city ?? undefined }));
  }
  const saved = useQuery({
    queryKey: ["saved", planId],
    queryFn: async () => (await supabase.from("saved_vendors").select("id, vendors(*)").eq("plan_id", planId)).data ?? [],
  });
  const savedRatings = useVendorRatings(
    (saved.data ?? []).map((s) => s.vendors?.id).filter((id): id is string => !!id),
  );
  const invites = useQuery({
    queryKey: ["external-invites", planId],
    queryFn: async () => (await supabase.from("external_vendor_invites").select("*").eq("plan_id", planId).order("created_at", { ascending: false })).data ?? [],
  });

  async function unsave(id: string) {
    await supabase.from("saved_vendors").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["saved", planId] });
  }

  async function copyInviteLink(token: string) {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      toast.success("RFP link copied — send it on WhatsApp or by SMS");
    } catch {
      toast.error("Could not copy the link — open the dispatch to see it.");
    }
  }

  async function setInviteStatus(id: string, status: InviteStatus) {
    const { error } = await supabase.from("external_vendor_invites").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Inquiry marked ${INVITE_STATUS_LABEL[status].toLowerCase()}`);
    qc.invalidateQueries({ queryKey: ["external-invites", planId] });
  }

  return (
    <div className="space-y-6">
      {planLocation && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-2.5 text-sm">
          <span>
            {autoLocation && (filters.state || filters.city)
              ? <>Showing vendors in your wedding location: <strong>{planLocation}</strong></>
              : <>Your wedding is in <strong>{planLocation}</strong>.</>}
          </span>
          {autoLocation ? (
            <button type="button" onClick={showAllNigeria} className="text-xs font-semibold text-primary underline">Show all Nigeria</button>
          ) : (
            <button type="button" onClick={matchPlanLocation} className="text-xs font-semibold text-primary underline">Match my wedding location</button>
          )}
        </div>
      )}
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
                <VendorCard key={s.id} v={s.vendors} rating={savedRatings.data?.[s.vendors.id]}>
                  <VendorActions vendor={s.vendors} planId={planId} />
                  <Button variant="ghost" size="sm" onClick={() => unsave(s.id)}>Remove</Button>
                </VendorCard>
              ))}
            </div>
            {saved.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No saved vendors yet.</p>}
          </section>
          <section>
            <h2 className="text-2xl font-semibold">Find registered vendors</h2>
            <div className="mt-3">
              <VendorFilters
                value={filters}
                onChange={setFilters}
                categories={cats.data ?? []}
                planLocation={plan}
                resultCount={search.data?.length}
              />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {search.data?.map((v) => <VendorCard key={v.id} v={v}><VendorActions vendor={v} planId={planId} /></VendorCard>)}
            </div>
            {search.data?.length === 0 && <Empty title="No registered vendors match">{emptySearchHint(filters)}</Empty>}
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
              <h2 className="text-lg font-semibold">RFP dispatches</h2>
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
                        {i.claimed_at && (
                          <p className="text-xs font-medium text-primary">
                            Claimed {new Date(i.claimed_at).toLocaleDateString()} · now a platform vendor
                          </p>
                        )}
                        {i.booking_id && (
                          <p className="text-xs font-medium text-primary">
                            Booked {i.converted_at ? new Date(i.converted_at).toLocaleDateString() : ""} ·{" "}
                            {money(Number(i.agreed_amount ?? 0), plan?.currency ?? "NGN")} synced to the budget
                          </p>
                        )}
                        {i.notified_channels.length > 0 && (
                          <p className="text-xs text-muted-foreground">Reached by {i.notified_channels.join(", ")}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                      {status === "accepted" && i.claimed_vendor_id && !i.booking_id && (
                        <ConvertInviteDialog
                          invite={{
                            id: i.id,
                            vendor_name: i.vendor_name,
                            category: i.category,
                            budget_allocated: i.budget_allocated,
                            wedding_date: i.wedding_date,
                          }}
                          planId={planId}
                          currency={plan?.currency ?? "NGN"}
                          planDate={plan?.wedding_date ?? null}
                        />
                      )}
                      {i.invite_token && status !== "declined" && (
                        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => copyInviteLink(i.invite_token)}>
                          RFP link
                        </Button>
                      )}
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
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <VendorFilters
            value={filters}
            onChange={setFilters}
            categories={cats.data ?? []}
            planLocation={plan}
            resultCount={externalResults.length}
            resultNoun={`external listing${externalResults.length === 1 ? "" : "s"}`}
          />
          <p className="text-sm text-muted-foreground">
            External listings do not carry platform ratings or verification, so those two filters apply to the platform tab only.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {externalResults.map((v) => (
              <ExternalVendorCard key={v.id} vendor={v} onContact={() => setMailboxVendor(v)} />
            ))}
          </div>
          {externalResults.length === 0 && (
            <Empty title="No external listings match">
              {emptySearchHint({ ...filters, minRating: undefined, verifiedOnly: undefined })}
            </Empty>
          )}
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
