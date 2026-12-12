/**
 * Paid tiers. `hasActiveEntitlement()` mirrors the `has_active_entitlement()` database function
 * and `hasVendorPro()` mirrors `has_vendor_pro()`: the database decides what an account may do,
 * this file decides what the UI offers and explains. Keep the two in step when a tier changes.
 */
export type EntitlementTier = "couple_wedding_pass" | "vendor_pro_monthly" | "vendor_pro_annual";
export type EntitlementStatus = "active" | "expired" | "cancelled";

export type Entitlement = {
  id: string;
  tier: EntitlementTier | string;
  status: EntitlementStatus | string;
  starts_at: string;
  expires_at: string | null;
  amount_paid?: number;
  payment_reference?: string | null;
};

export const COUPLE_PASS_TIER: EntitlementTier = "couple_wedding_pass";
export const VENDOR_PRO_TIERS: EntitlementTier[] = ["vendor_pro_monthly", "vendor_pro_annual"];

// Only what the database actually grants today. Exports and revenue statements are not
// built, so they must not be sold here until they are.
export const COUPLE_PASS_BENEFITS = [
  "Unlimited plan edits — no 10-a-day limit",
  "Unlimited AI planner questions — no 30-a-day limit",
];

export const VENDOR_PRO_BENEFITS = [
  "Top of category and state search results",
  "Pro badge on your vendor card",
  "No limit on unanswered booking requests (free profiles hold 3)",
  "20 images per portfolio post instead of 10, with no total limit (free profiles hold 15)",
];

/** Unanswered booking requests a free vendor may hold (enforced by `bookings_inquiry_cap`). */
export const FREE_INQUIRY_LIMIT = 3;

/** Images across a free vendor's whole portfolio (enforced by `portfolio_total_limit`). */
export const FREE_PORTFOLIO_IMAGES = 15;

export const PRICES = {
  couplePass: { amount: 5_000, label: "₦5,000", period: "once", note: "One payment for this wedding, no renewal." },
  vendorMonthly: { amount: 5_000, label: "₦5,000", period: "per month", note: "Cancel any time; access runs to the end of the paid month." },
  vendorAnnual: { amount: 45_000, label: "₦45,000", period: "per year", note: "Two months free compared with monthly." },
} as const;

/** How a paid tier is activated: no card gateway, so the platform records the transfer. */
export const PAYMENT_NOTE =
  "Pay by bank transfer, then send the payment reference to 9jaweddingplanner@gmail.com. An administrator records it and the tier starts immediately — the platform never holds or releases funds.";

export const TIER_LABEL: Record<string, string> = {
  couple_wedding_pass: "Couple Wedding Pass",
  vendor_pro_monthly: "Vendor Pro (monthly)",
  vendor_pro_annual: "Vendor Pro (annual)",
};

export function tierLabel(tier: string): string {
  return TIER_LABEL[tier] ?? tier;
}

/** An entitlement counts only while it is active and has not passed its expiry. */
export function isEntitlementActive(
  entitlement: Pick<Entitlement, "status" | "expires_at">,
  now: Date = new Date(),
): boolean {
  if (entitlement.status !== "active") return false;
  if (!entitlement.expires_at) return true;
  const expires = new Date(entitlement.expires_at).getTime();
  return Number.isFinite(expires) && expires > now.getTime();
}

export function hasActiveEntitlement(
  entitlements: Entitlement[] | null | undefined,
  tier: EntitlementTier,
  now: Date = new Date(),
): boolean {
  return (entitlements ?? []).some((e) => e.tier === tier && isEntitlementActive(e, now));
}

export function hasCouplePass(entitlements: Entitlement[] | null | undefined, now: Date = new Date()): boolean {
  return hasActiveEntitlement(entitlements, COUPLE_PASS_TIER, now);
}

export function hasVendorPro(entitlements: Entitlement[] | null | undefined, now: Date = new Date()): boolean {
  return VENDOR_PRO_TIERS.some((tier) => hasActiveEntitlement(entitlements, tier, now));
}

/** The live entitlement for a tier, for showing "active until …" on the pricing card. */
export function activeEntitlement(
  entitlements: Entitlement[] | null | undefined,
  tiers: EntitlementTier[],
  now: Date = new Date(),
): Entitlement | null {
  return (entitlements ?? []).find((e) => tiers.includes(e.tier as EntitlementTier) && isEntitlementActive(e, now)) ?? null;
}

/** Images allowed in one portfolio post on the current tier (migration `0026`). */
export function portfolioImageLimit(pro: boolean): number {
  return pro ? 20 : 10;
}

/** Whole days left on a time-limited entitlement; `null` for a one-off pass. */
export function daysRemaining(entitlement: Pick<Entitlement, "expires_at"> | null, now: Date = new Date()): number | null {
  if (!entitlement?.expires_at) return null;
  const ms = new Date(entitlement.expires_at).getTime() - now.getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.ceil(ms / 86_400_000));
}
