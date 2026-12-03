import { describe, expect, it } from "vitest";
import {
  COUPLE_PASS_TIER,
  activeEntitlement,
  daysRemaining,
  hasActiveEntitlement,
  hasCouplePass,
  hasVendorPro,
  isEntitlementActive,
  portfolioImageLimit,
  tierLabel,
  type Entitlement,
} from "./entitlements";

const NOW = new Date("2026-12-03T12:00:00Z");

function entitlement(over: Partial<Entitlement> = {}): Entitlement {
  return {
    id: over.id ?? "e1",
    tier: "couple_wedding_pass",
    status: "active",
    starts_at: "2026-12-01T00:00:00Z",
    expires_at: null,
    amount_paid: 5000,
    payment_reference: null,
    ...over,
  };
}

describe("isEntitlementActive", () => {
  it("treats a lifetime pass with no expiry as active", () => {
    expect(isEntitlementActive(entitlement(), NOW)).toBe(true);
  });

  it("stops counting after expiry or when cancelled", () => {
    expect(isEntitlementActive(entitlement({ expires_at: "2026-12-02T00:00:00Z" }), NOW)).toBe(false);
    expect(isEntitlementActive(entitlement({ expires_at: "2027-01-03T00:00:00Z" }), NOW)).toBe(true);
    expect(isEntitlementActive(entitlement({ status: "cancelled" }), NOW)).toBe(false);
    expect(isEntitlementActive(entitlement({ status: "expired" }), NOW)).toBe(false);
  });
});

describe("hasActiveEntitlement", () => {
  it("needs the exact tier", () => {
    const rows = [entitlement({ tier: "vendor_pro_monthly", expires_at: "2027-01-01T00:00:00Z" })];
    expect(hasActiveEntitlement(rows, "vendor_pro_monthly", NOW)).toBe(true);
    expect(hasActiveEntitlement(rows, COUPLE_PASS_TIER, NOW)).toBe(false);
    expect(hasActiveEntitlement(null, COUPLE_PASS_TIER, NOW)).toBe(false);
  });

  it("counts either Pro cadence as Pro", () => {
    expect(hasVendorPro([entitlement({ tier: "vendor_pro_annual", expires_at: "2027-06-01T00:00:00Z" })], NOW)).toBe(true);
    expect(hasVendorPro([entitlement()], NOW)).toBe(false);
  });

  it("only gives the couple pass to a live pass", () => {
    expect(hasCouplePass([entitlement()], NOW)).toBe(true);
    expect(hasCouplePass([entitlement({ status: "expired" })], NOW)).toBe(false);
  });
});

describe("activeEntitlement", () => {
  it("finds the live row for a set of tiers", () => {
    const rows = [
      entitlement({ id: "old", tier: "vendor_pro_monthly", status: "expired" }),
      entitlement({ id: "live", tier: "vendor_pro_annual", expires_at: "2027-02-01T00:00:00Z" }),
    ];
    expect(activeEntitlement(rows, ["vendor_pro_monthly", "vendor_pro_annual"], NOW)?.id).toBe("live");
    expect(activeEntitlement(rows, [COUPLE_PASS_TIER], NOW)).toBeNull();
  });
});

describe("limits and labels", () => {
  it("raises the portfolio limit for Pro only", () => {
    expect(portfolioImageLimit(false)).toBe(10);
    expect(portfolioImageLimit(true)).toBe(20);
  });

  it("counts the days left, and gives a one-off pass none", () => {
    expect(daysRemaining({ expires_at: "2026-12-13T12:00:00Z" }, NOW)).toBe(10);
    expect(daysRemaining({ expires_at: "2026-12-01T12:00:00Z" }, NOW)).toBe(0);
    expect(daysRemaining({ expires_at: null }, NOW)).toBeNull();
  });

  it("names a tier for the UI, falling back to the raw value", () => {
    expect(tierLabel("couple_wedding_pass")).toBe("Couple Wedding Pass");
    expect(tierLabel("mystery_tier")).toBe("mystery_tier");
  });
});
