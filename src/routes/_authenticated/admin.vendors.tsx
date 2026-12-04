import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { ProPill } from "@/components/pro-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { niceDate } from "@/lib/ng";
import { proTierFor, useVendorProTiers } from "@/lib/pro-vendors";
import { vendorPhone, VENDOR_CONTACT_SELECT } from "@/lib/vendor-contact";

export const Route = createFileRoute("/_authenticated/admin/vendors")({
  validateSearch: (search: Record<string, unknown>): { q?: string; status?: string } => ({
    q: typeof search.q === "string" ? search.q : undefined,
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: VendorDesk,
});

const STATUSES = ["all", "pending", "approved", "declined", "suspended", "blacklisted"] as const;

// `suspended` is a temporary hold and `blacklisted` a permanent revocation; both need a reason
// (enforced again by vendors_guard) and both take the vendor out of public search immediately.
type GovernedStatus = "approved" | "declined" | "pending" | "suspended" | "blacklisted";

const REASON_PROMPT: Partial<Record<GovernedStatus, string>> = {
  declined: "Reason for declining (the vendor is notified)",
  suspended: "Reason for suspending this vendor (shown in their studio)",
  blacklisted: "Reason for blacklisting this vendor (shown in their studio)",
};

const STATUS_TONE: Record<string, string> = {
  approved: "bg-accent",
  declined: "bg-destructive/10 text-destructive",
  suspended: "bg-gold/20 text-foreground",
  blacklisted: "bg-destructive/15 text-destructive",
};

function VendorDesk() {
  const { q, status = "all" } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const vendors = useQuery({
    queryKey: ["admin-vendors", q, status],
    queryFn: async () => {
      let query = supabase.from("vendors").select(`*, ${VENDOR_CONTACT_SELECT}`).order("created_at", { ascending: false }).limit(200);
      if (status !== "all") query = query.eq("status", status);
      if (q) query = query.ilike("business_name", `%${q}%`);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  // Who is paying for Vendor Pro, so an approved vendor's boost is explained on this desk.
  const proTiers = useVendorProTiers();

  const payouts = useQuery({
    queryKey: ["admin-payouts"],
    queryFn: async () => (await supabase.from("vendor_payout_accounts").select("*")).data ?? [],
  });
  const payoutFor = (vendorId: string) => payouts.data?.find((p) => p.vendor_id === vendorId);

  async function setStatus(id: string, next: GovernedStatus) {
    const needsReason = next === "declined" || next === "suspended" || next === "blacklisted";
    let reason: string | null = null;
    if (needsReason) {
      const answer = prompt(REASON_PROMPT[next] ?? "Reason");
      if (!answer || !answer.trim()) return;
      reason = answer.trim();
    }
    if (next === "blacklisted") {
      const sure = confirm(
        "Blacklist this vendor? They disappear from search and cannot receive new booking requests until an administrator reinstates them.",
      );
      if (!sure) return;
    }
    const { error } = await supabase
      .from("vendors")
      .update({ status: next, decline_reason: next === "declined" ? reason : null, status_reason: reason })
      .eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Vendor set to ${next}`);
    qc.invalidateQueries({ queryKey: ["admin-vendors"] });
    qc.invalidateQueries({ queryKey: ["platform-analytics"] });
    qc.invalidateQueries({ queryKey: ["vendors"] });
  }

  return (
    <AdminPage
      title="Vendors & verification"
      subtitle="Approve, decline, suspend or blacklist a vendor. A suspended or blacklisted vendor leaves public search at once and cannot receive new booking requests. Payout accounts are visible only to admins, the owner, and couples who booked them."
      actions={
        <Input
          defaultValue={q ?? ""}
          placeholder="Search business name"
          className="w-56"
          onKeyDown={(e) => {
            if (e.key === "Enter") navigate({ to: "/admin/vendors", search: { q: (e.target as HTMLInputElement).value || undefined, status: status === "all" ? undefined : status } });
          }}
        />
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Button
            key={s}
            size="sm"
            variant={status === s ? "default" : "outline"}
            onClick={() => navigate({ to: "/admin/vendors", search: { q, status: s === "all" ? undefined : s } })}
            className="capitalize"
          >
            {s}
          </Button>
        ))}
      </div>

      {vendors.isLoading && <p className="text-muted-foreground">Loading vendors…</p>}
      {vendors.data?.length === 0 && <p className="text-muted-foreground">No vendors match this filter.</p>}

      <div className="space-y-3">
        {vendors.data?.map((v) => {
          const payout = payoutFor(v.id);
          const off = v.status === "suspended" || v.status === "blacklisted";
          const pro = proTierFor(proTiers.data, v.user_id);
          return (
            <div key={v.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-xl">{v.business_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {(v.categories ?? []).join(", ")} · {[v.city, v.state].filter(Boolean).join(", ") || "No location"} · {vendorPhone(v) ?? "No phone"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {v.status} · joined {niceDate(v.created_at)} · {v.social_verified ? "social verified" : "not verified"}
                    {v.cac_number && ` · CAC ${v.cac_number}`}
                    {v.years_experience != null && ` · ${v.years_experience} yrs`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {pro && <ProPill pro={pro} boosted={v.status === "approved"} />}
                  <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_TONE[v.status] ?? "bg-secondary"}`}>{v.status}</span>
                </div>
              </div>
              {off && v.status_reason && (
                <p className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs">
                  <span className="font-semibold">{v.status === "blacklisted" ? "Blacklisted" : "Suspended"}:</span> {v.status_reason}
                  {v.status_updated_at && <> · {niceDate(v.status_updated_at)}</>}
                </p>
              )}
              {v.description && <p className="mt-2 line-clamp-2 text-sm">{v.description}</p>}
              {!!v.social_links?.length && (
                <div className="mt-1 flex flex-wrap gap-2 text-xs">
                  {v.social_links.map((s) => <a key={s} href={s} target="_blank" rel="noreferrer" className="text-primary underline">{s}</a>)}
                </div>
              )}
              {payout && (
                <p className="mt-2 rounded-lg bg-secondary/50 px-3 py-1.5 text-xs">
                  <span className="font-semibold">Payout:</span> {payout.bank_name} · {payout.account_number} · {payout.account_name}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {off && <Button size="sm" onClick={() => setStatus(v.id, "approved")}>Reinstate</Button>}
                {v.status !== "approved" && !off && <Button size="sm" onClick={() => setStatus(v.id, "approved")}>Approve</Button>}
                {v.status !== "declined" && <Button size="sm" variant="outline" onClick={() => setStatus(v.id, "declined")}>Decline</Button>}
                {v.status !== "suspended" && <Button size="sm" variant="outline" onClick={() => setStatus(v.id, "suspended")}>Suspend</Button>}
                {v.status !== "blacklisted" && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setStatus(v.id, "blacklisted")}>Blacklist</Button>}
                {v.status !== "pending" && <Button size="sm" variant="ghost" onClick={() => setStatus(v.id, "pending")}>Reopen</Button>}
              </div>
            </div>
          );
        })}
      </div>
    </AdminPage>
  );
}
