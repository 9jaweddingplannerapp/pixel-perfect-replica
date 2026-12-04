import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Check, CreditCard, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { OFFICIAL_EMAIL } from "@/lib/contact";
import {
  COUPLE_PASS_BENEFITS,
  COUPLE_PASS_TIER,
  PAYMENT_NOTE,
  PRICES,
  VENDOR_PRO_BENEFITS,
  VENDOR_PRO_TIERS,
  activeEntitlement,
  daysRemaining,
  type Entitlement,
} from "@/lib/entitlements";
import { getPaymentIntentStatus, startPaystackCheckout } from "@/lib/paystack.functions";
import { koboLabel, type PaystackTier } from "@/lib/paystack";
import { niceDate } from "@/lib/ng";

/** The signed-in account's paid tiers. RLS only ever returns the caller's own rows. */
export function useMyEntitlements() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-entitlements", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_entitlements").select("*").eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []) as Entitlement[];
    },
  });
}

function activationHref(tier: "couple" | "vendor"): string {
  const subject = tier === "couple" ? "Couple Wedding Pass — activate my account" : "Vendor Pro — activate my business";
  const body = `Send this after your transfer: amount, bank, date and the payment reference, plus the email on your 9Ja Wedding Planner account.`;
  return `mailto:${OFFICIAL_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function Benefits({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-1.5">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * The card payment return trip. Paystack sends the buyer back to `/plans?payment=<reference>`;
 * this reads that reference, asks the server for the intent's state, and refreshes the
 * entitlements when the webhook has settled it. Settlement itself never happens here — the
 * signature-verified webhook is the only writer (migration `0034`).
 */
function PaystackReturn() {
  const qc = useQueryClient();
  const status = useServerFn(getPaymentIntentStatus);
  const [reference, setReference] = useState("");
  const [state, setState] = useState<"checking" | "paid" | "pending" | "failed" | "unknown">("checking");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const value = params.get("payment");
    if (!value) return;
    setReference(value);
    // Drop the parameter so a refresh does not show a stale card.
    params.delete("payment");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    window.history.replaceState({}, "", next);
  }, []);

  useEffect(() => {
    if (!reference) return;
    let cancelled = false;
    let tries = 0;

    async function poll() {
      tries += 1;
      try {
        const result = await status({ data: { reference } });
        if (cancelled) return;
        setNote(result.message || result.error);
        if (result.status === "paid") {
          setState("paid");
          qc.invalidateQueries({ queryKey: ["my-entitlements"] });
          return;
        }
        if (result.status === "failed" || result.status === "abandoned" || !result.ok) {
          setState("failed");
          return;
        }
        setState("pending");
        if (tries < 12) window.setTimeout(poll, 5000);
      } catch (error) {
        if (!cancelled) {
          setState("unknown");
          setNote((error as Error).message);
        }
      }
    }

    void poll();
    return () => {
      cancelled = true;
    };
  }, [reference, status, qc]);

  if (!reference) return null;

  return (
    <div className="mb-3 rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm">
      <p className="font-medium">
        {state === "checking" && "Checking your payment…"}
        {state === "pending" && "Waiting for Paystack to confirm the payment…"}
        {state === "paid" && "Payment confirmed — your tier is active."}
        {state === "failed" && "That payment was not completed."}
        {state === "unknown" && "We could not read that payment."}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Reference <code className="rounded bg-secondary px-1">{reference}</code>
        {note ? ` · ${note}` : ""}
      </p>
      {state === "failed" && (
        <p className="mt-1 text-xs text-muted-foreground">
          Nothing was charged to your tier. Try again below, or email {OFFICIAL_EMAIL} with the reference.
        </p>
      )}
    </div>
  );
}

/**
 * The pricing card for one audience, with no hidden fees: the exact price, what the tier does,
 * and — when it is live — the expiry. Card checkout runs through Paystack when it is
 * configured; the bank-transfer route an administrator records always stays available.
 */
export function PricingPanel({ audience }: { audience: "couple" | "vendor" }) {
  const qc = useQueryClient();
  const { data, isLoading } = useMyEntitlements();
  const checkout = useServerFn(startPaystackCheckout);
  const live =
    audience === "couple"
      ? activeEntitlement(data, [COUPLE_PASS_TIER])
      : activeEntitlement(data, VENDOR_PRO_TIERS);
  const days = daysRemaining(live);
  const price = audience === "couple" ? PRICES.couplePass : PRICES.vendorMonthly;
  const [tier, setTier] = useState<PaystackTier>(
    audience === "couple" ? "couple_wedding_pass" : "vendor_pro_monthly",
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [offlineRef, setOfflineRef] = useState("");

  async function pay() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setOfflineRef("");
    try {
      const result = await checkout({ data: { tier } });
      if (result.ok) {
        window.location.assign(result.url);
        return;
      }
      setMessage(result.message);
      if (result.reference && result.offline) setOfflineRef(result.reference);
      qc.invalidateQueries({ queryKey: ["my-entitlements"] });
    } catch (error) {
      setMessage((error as Error).message || "Could not start the checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-gold/40 bg-card p-5">
      <PaystackReturn />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">
            <Sparkles className="h-3.5 w-3.5" /> {audience === "couple" ? "Couple Wedding Pass" : "Vendor Pro"}
          </p>
          <p className="mt-1 font-display text-3xl font-semibold">
            {(tier === "vendor_pro_annual" ? PRICES.vendorAnnual : price).label}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              {(tier === "vendor_pro_annual" ? PRICES.vendorAnnual : price).period}
            </span>
          </p>
          {audience === "vendor" && (
            <p className="text-sm text-muted-foreground">
              or {PRICES.vendorAnnual.label} {PRICES.vendorAnnual.period} — {PRICES.vendorAnnual.note}
            </p>
          )}
          {audience === "couple" && <p className="text-sm text-muted-foreground">{PRICES.couplePass.note}</p>}
        </div>
        {live ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            <BadgeCheck className="h-4 w-4" /> Active{days != null ? ` · ${days} day${days === 1 ? "" : "s"} left` : ""}
          </span>
        ) : (
          <span className="rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground">
            {isLoading ? "Checking…" : "Not active"}
          </span>
        )}
      </div>

      <Benefits items={audience === "couple" ? COUPLE_PASS_BENEFITS : VENDOR_PRO_BENEFITS} />

      {!isLoading && !live && (
        <div className="mt-4 space-y-2">
          {audience === "vendor" && (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={tier === "vendor_pro_monthly" ? "default" : "outline"}
                onClick={() => setTier("vendor_pro_monthly")}
              >
                Monthly
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tier === "vendor_pro_annual" ? "default" : "outline"}
                onClick={() => setTier("vendor_pro_annual")}
              >
                Annual
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="gold" onClick={pay} disabled={busy}>
              <CreditCard className="h-4 w-4" /> {busy ? "Starting…" : `Pay with card · ${koboLabel(
                tier === "vendor_pro_annual" ? 4_500_000 : 500_000,
              )}`}
            </Button>
            <Button asChild variant="outline">
              <a href={activationHref(audience)}>Pay by transfer instead</a>
            </Button>
          </div>
          {message && <p className="text-xs text-muted-foreground">{message}</p>}
          {offlineRef && (
            <p className="text-xs text-muted-foreground">
              Quote reference <code className="rounded bg-secondary px-1">{offlineRef}</code> in your transfer, then send
              the details to {OFFICIAL_EMAIL}.
            </p>
          )}
          <p className="text-xs text-muted-foreground">{PAYMENT_NOTE}</p>
        </div>
      )}
      {live && <p className="mt-3 text-xs text-muted-foreground">{PAYMENT_NOTE}</p>}
    </section>
  );
}
