import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Check, Sparkles } from "lucide-react";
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
 * The pricing card for one audience, with no hidden fees: the exact price, what the tier does,
 * and — when it is live — the expiry. There is no card gateway on purpose, so the call to action
 * is the transfer instructions, not a checkout button.
 */
export function PricingPanel({ audience }: { audience: "couple" | "vendor" }) {
  const { data, isLoading } = useMyEntitlements();
  const live =
    audience === "couple"
      ? activeEntitlement(data, [COUPLE_PASS_TIER])
      : activeEntitlement(data, VENDOR_PRO_TIERS);
  const days = daysRemaining(live);
  const price = audience === "couple" ? PRICES.couplePass : PRICES.vendorMonthly;

  return (
    <section className="rounded-2xl border border-gold/40 bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">
            <Sparkles className="h-3.5 w-3.5" /> {audience === "couple" ? "Couple Wedding Pass" : "Vendor Pro"}
          </p>
          <p className="mt-1 font-display text-3xl font-semibold">
            {price.label} <span className="text-sm font-normal text-muted-foreground">{price.period}</span>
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
          <Button asChild variant="gold">
            <a href={activationHref(audience)}>{audience === "couple" ? "Get the Wedding Pass" : "Upgrade to Vendor Pro"}</a>
          </Button>
          <p className="text-xs text-muted-foreground">{PAYMENT_NOTE}</p>
        </div>
      )}
      {live && <p className="mt-3 text-xs text-muted-foreground">{PAYMENT_NOTE}</p>}
    </section>
  );
}
