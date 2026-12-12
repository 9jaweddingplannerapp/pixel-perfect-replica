import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, Search, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { naira } from "@/lib/admin";
import { niceDate } from "@/lib/ng";
import {
  PAYMENT_NOTE,
  PRICES,
  isEntitlementActive,
  tierLabel,
  type EntitlementTier,
} from "@/lib/entitlements";
import { ADMIN_PRO_QUERY_KEY, PRO_VENDOR_QUERY_KEY } from "@/lib/pro-vendors";
import { koboToNaira, reconcilePayments, reconciliationHint } from "@/lib/reconcile";

export const Route = createFileRoute("/_authenticated/admin/entitlements")({
  component: EntitlementsDesk,
});

type EntitlementRow = Database["public"]["Tables"]["user_entitlements"]["Row"];
type Account = { user_id: string; email: string; full_name: string; active_tiers: string[] };

const TIERS: EntitlementTier[] = ["couple_wedding_pass", "vendor_pro_monthly", "vendor_pro_annual"];

const DEFAULT_AMOUNT: Record<EntitlementTier, string> = {
  couple_wedding_pass: String(PRICES.couplePass.amount),
  vendor_pro_monthly: String(PRICES.vendorMonthly.amount),
  vendor_pro_annual: String(PRICES.vendorAnnual.amount),
};

function statusLabel(row: EntitlementRow): string {
  if (row.status === "cancelled") return "Revoked";
  if (isEntitlementActive(row)) return row.expires_at ? `Active · until ${niceDate(row.expires_at)}` : "Active · no expiry";
  // An `active` row past its expiry reads as expired too; the sweep only relabels it later.
  return row.expires_at ? `Expired · ${niceDate(row.expires_at)}` : "Expired";
}

/** Who recorded, extended and revoked a row. Rows written before `0028` have no actor. */
function auditTrail(row: EntitlementRow): string {
  const parts = [row.recorded_by_email ? `Recorded by ${row.recorded_by_email}` : "Recorder not recorded"];
  if (row.extended_at) {
    parts.push(`Extended ${niceDate(row.extended_at)}${row.extended_by_email ? ` by ${row.extended_by_email}` : ""}`);
  }
  if (row.revoked_at) {
    parts.push(`Revoked ${niceDate(row.revoked_at)}${row.revoked_by_email ? ` by ${row.revoked_by_email}` : ""}`);
  }
  return parts.join(" · ");
}

/** The tiers that count right now, taken from the freshly loaded ledger rather than a search snapshot. */
function liveTiers(rows: EntitlementRow[] | undefined): string[] {
  const tiers = (rows ?? []).filter((row) => isEntitlementActive(row)).map((row) => row.tier);
  return Array.from(new Set(tiers));
}

function TierPills({ tiers, empty }: { tiers: string[]; empty: string }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {tiers.length === 0 && <span className="text-xs text-muted-foreground">{empty}</span>}
      {tiers.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-[11px] font-semibold">
          <BadgeCheck className="h-3 w-3" /> {tierLabel(t)}
        </span>
      ))}
    </div>
  );
}

/**
 * Records a transfer against an account: the only place a paid tier can be created, extended or
 * revoked. Every write goes through the admin-only database functions — the table has no client
 * INSERT/UPDATE policy, so this screen cannot be used to grant a tier to oneself.
 */
function EntitlementsDesk() {
  const qc = useQueryClient();
  const [term, setTerm] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [tier, setTier] = useState<EntitlementTier>("vendor_pro_monthly");
  const [amount, setAmount] = useState(DEFAULT_AMOUNT.vendor_pro_monthly);
  const [reference, setReference] = useState("");
  const [months, setMonths] = useState("");
  const [busy, setBusy] = useState(false);

  const accounts = useQuery({
    queryKey: ["admin-accounts", submitted],
    enabled: submitted.trim().length >= 3,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_find_accounts", { _q: submitted.trim() });
      if (error) throw error;
      return (data ?? []) as Account[];
    },
  });

  const ledger = useQuery({
    queryKey: ["admin-entitlements", account?.user_id],
    enabled: !!account,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_entitlements")
        .select("*")
        .eq("user_id", account!.user_id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const intents = useQuery({
    queryKey: ["admin-payment-intents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_intents")
        .select("reference, user_id, tier, amount_kobo, status, paid_at, created_at")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

  const allEntitlements = useQuery({
    queryKey: ["admin-entitlements-references"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_entitlements")
        .select("payment_reference")
        .not("payment_reference", "is", null)
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });

  const reconciliation = reconcilePayments(intents.data, allEntitlements.data);

  const recent = useQuery({
    queryKey: ["admin-entitlements-recent"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_entitlements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      return data;
    },
  });

  /** Reload the account's ledger and the search result before releasing the buttons, so the
   * active-tier pills reflect the write the admin just made without a second search. */
  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin-entitlements"] }),
      qc.invalidateQueries({ queryKey: ["admin-accounts"] }),
      qc.invalidateQueries({ queryKey: PRO_VENDOR_QUERY_KEY }),
      qc.invalidateQueries({ queryKey: ADMIN_PRO_QUERY_KEY }),
      qc.invalidateQueries({ queryKey: ["vendors"] }),
      qc.invalidateQueries({ queryKey: ["admin-vendors"] }),
      qc.invalidateQueries({ queryKey: ["platform-analytics"] }),
    ]);
  }

  const selectedTiers = liveTiers(ledger.data);
  const tiersOf = (a: Account) =>
    a.user_id === account?.user_id && ledger.data ? selectedTiers : a.active_tiers;

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) {
      return toast.error("Enter the amount received, or 0 for a complimentary tier.");
    }
    const paidMonths = months.trim() === "" ? null : Number(months);
    if (paidMonths !== null && (!Number.isInteger(paidMonths) || paidMonths < 1 || paidMonths > 36)) {
      return toast.error("Months must be a whole number between 1 and 36, or left blank for the standard term.");
    }
    setBusy(true);
    const { error } = await supabase.rpc("admin_grant_entitlement", {
      _user: account.user_id,
      _tier: tier,
      _amount: value,
      ...(reference.trim() ? { _reference: reference.trim() } : {}),
      ...(paidMonths !== null ? { _months: paidMonths } : {}),
    });
    if (error) {
      setBusy(false);
      return toast.error(error.message);
    }
    toast.success(`${tierLabel(tier)} recorded`);
    setReference("");
    setMonths("");
    await refresh();
    setBusy(false);
  }

  async function extend(row: EntitlementRow) {
    const add = row.tier === "vendor_pro_annual" ? 12 : 1;
    setBusy(true);
    const { data, error } = await supabase.rpc("admin_extend_entitlement", { _id: row.id, _months: add });
    if (error) {
      setBusy(false);
      return toast.error(error.message);
    }
    toast.success(`Extending to ${niceDate(data as string)}`);
    await refresh();
    setBusy(false);
  }

  async function revoke(row: EntitlementRow) {
    if (!confirm(`Revoke ${tierLabel(row.tier)} now? The customer loses the tier immediately; the payment stays in the ledger.`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("admin_revoke_entitlement", { _id: row.id });
    if (error) {
      setBusy(false);
      return toast.error(error.message);
    }
    toast.success("Tier revoked");
    await refresh();
    setBusy(false);
  }

  return (
    <AdminPage
      title="Paid tiers"
      subtitle="Find the account that paid, record the reference, then extend or revoke the tier. Nothing here charges a card — the platform records a transfer and the database grants the privileges."
    >
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Search className="h-4 w-4 text-gold" /> Find the account
        </h2>
        <p className="text-xs text-muted-foreground">Search by the email on the account or the profile name (at least 3 characters).</p>
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setAccount(null);
            setSubmitted(term.trim());
          }}
        >
          <Input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="e.g. ada@example.com or Ada Obi"
            className="w-full sm:w-80"
          />
          <Button type="submit" disabled={term.trim().length < 3}>Search</Button>
        </form>

        {accounts.isFetching && <p className="mt-3 text-sm text-muted-foreground">Looking up accounts…</p>}
        {submitted.length >= 3 && accounts.data?.length === 0 && (
          <p className="mt-3 text-sm text-muted-foreground">No account matched “{submitted}”. Ask the customer for the exact email they signed up with.</p>
        )}
        {!!accounts.data?.length && (
          <ul className="mt-3 divide-y divide-border">
            {accounts.data.map((a) => (
              <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{a.email || "No email on file"}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.full_name || "Unnamed profile"} · {a.user_id.slice(0, 8)}…
                  </p>
                  <TierPills tiers={tiersOf(a)} empty="No active tier" />
                </div>
                <Button size="sm" variant={account?.user_id === a.user_id ? "default" : "outline"} onClick={() => setAccount(a)}>
                  {account?.user_id === a.user_id ? "Selected" : "Open"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {account && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <form onSubmit={grant} className="rounded-2xl border border-gold/40 bg-card p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <Sparkles className="h-4 w-4 text-gold" /> Record a payment
            </h2>
            <p className="text-xs text-muted-foreground">
              {account.email || "Selected account"} · {account.full_name || "Unnamed profile"}
            </p>
            <div className="mt-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Active now</span>
              <TierPills tiers={selectedTiers} empty="No active tier — record a payment below" />
            </div>
            <div className="mt-3 space-y-3">
              <div>
                <Label>Paid tier</Label>
                <Select
                  value={tier}
                  onValueChange={(value) => {
                    const next = value as EntitlementTier;
                    setTier(next);
                    setAmount(DEFAULT_AMOUNT[next]);
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIERS.map((t) => (
                      <SelectItem key={t} value={t}>{tierLabel(t)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Amount received (₦)</Label>
                <Input
                  type="number"
                  min={0}
                  step={500}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={DEFAULT_AMOUNT[tier]}
                />
              </div>
              <div>
                <Label>Payment reference</Label>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Bank transfer reference" />
                <p className="mt-1 text-[11px] text-muted-foreground">One row per reference, so a transfer cannot be recorded twice.</p>
              </div>
              <div>
                <Label>Term in months (optional)</Label>
                <Input
                  type="number"
                  min={1}
                  max={36}
                  value={months}
                  onChange={(e) => setMonths(e.target.value)}
                  placeholder="Standard term for the tier"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  The Couple Wedding Pass never expires; Pro runs for its paid term.
                </p>
              </div>
              <Button type="submit" variant="gold" disabled={busy}>Record and activate</Button>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">{PAYMENT_NOTE}</p>
          </form>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-semibold">This account's tiers</h2>
            <p className="text-xs text-muted-foreground">Every payment ever recorded, newest first.</p>
            {ledger.isLoading && <p className="mt-2 text-sm text-muted-foreground">Loading…</p>}
            {ledger.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No tier has been recorded for this account yet.</p>}
            <ul className="mt-2 divide-y divide-border">
              {ledger.data?.map((row) => (
                <li key={row.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{tierLabel(row.tier)}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] ${
                        row.status === "cancelled"
                          ? "bg-destructive/10 text-destructive"
                          : isEntitlementActive(row)
                            ? "bg-accent"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {statusLabel(row)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {naira(row.amount_paid)}
                    {row.payment_reference ? ` · ref ${row.payment_reference}` : " · no reference"}
                    {` · recorded ${niceDate(row.starts_at)}`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{auditTrail(row)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {row.tier !== "couple_wedding_pass" && row.status !== "cancelled" && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => extend(row)}>
                        {row.tier === "vendor_pro_annual" ? "Add a year" : "Add a month"}
                      </Button>
                    )}
                    {row.status !== "cancelled" && (
                      <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => revoke(row)}>
                        Revoke
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">Card checkouts & reconciliation</h2>
        <p className="text-xs text-muted-foreground">
          Every Paystack checkout, matched to a tier by its reference. A paid checkout with no tier is money in and
          nothing granted — record the reference above or refund it.
        </p>
        <p className={`mt-2 text-sm ${reconciliation.paidNotGranted.length ? "text-destructive" : "text-muted-foreground"}`}>
          {reconciliationHint(reconciliation)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {reconciliation.paidAndGranted} granted · {reconciliation.pending} pending · {reconciliation.failed} failed ·{" "}
          {reconciliation.abandoned} abandoned
        </p>
        {reconciliation.paidNotGranted.length > 0 && (
          <ul className="mt-3 divide-y divide-border rounded-xl border border-destructive/40 text-sm">
            {reconciliation.paidNotGranted.map((intent) => (
              <li key={intent.reference} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="font-medium">{tierLabel(intent.tier)} · {naira(koboToNaira(intent.amount_kobo))}</p>
                  <p className="text-xs text-muted-foreground">
                    ref {intent.reference} · {intent.user_id.slice(0, 8)}… · paid {niceDate(intent.paid_at)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setReference(intent.reference);
                    setTier(intent.tier as EntitlementTier);
                    setAmount(String(koboToNaira(intent.amount_kobo)));
                    toast.message("Reference copied into the payment form. Search the account, then record it.");
                  }}
                >
                  Use this reference
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">Recently recorded</h2>
        <p className="text-xs text-muted-foreground">
          The last 25 tier records across the platform. Search the account above to extend or revoke one.
        </p>
        {recent.isLoading && <p className="mt-2 text-sm text-muted-foreground">Loading…</p>}
        {recent.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing has been recorded yet.</p>}
        {!!recent.data?.length && (
          <ul className="mt-2 divide-y divide-border text-sm">
            {recent.data.map((row) => (
              <li key={row.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{tierLabel(row.tier)} · {naira(row.amount_paid)}</span>
                  <span className="text-xs text-muted-foreground">
                    {statusLabel(row)} · {row.user_id.slice(0, 8)}… · {row.payment_reference ?? "no reference"}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{auditTrail(row)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminPage>
  );
}
