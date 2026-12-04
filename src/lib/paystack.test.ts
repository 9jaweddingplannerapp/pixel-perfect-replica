import { describe, expect, it } from "vitest";
import {
  TIER_PRICE_KOBO,
  intentOutcomeForEvent,
  isPaystackTier,
  koboLabel,
  readIntentStart,
  readIntentStatus,
} from "./paystack";

describe("paystack tiers", () => {
  it("accepts the three paid tiers only", () => {
    expect(isPaystackTier("couple_wedding_pass")).toBe(true);
    expect(isPaystackTier("vendor_pro_annual")).toBe(true);
    expect(isPaystackTier("free")).toBe(false);
    expect(isPaystackTier(null)).toBe(false);
  });

  it("prices the tiers in kobo", () => {
    expect(TIER_PRICE_KOBO.couple_wedding_pass).toBe(500_000);
    expect(TIER_PRICE_KOBO.vendor_pro_monthly).toBe(500_000);
    expect(TIER_PRICE_KOBO.vendor_pro_annual).toBe(4_500_000);
  });

  it("prints kobo as naira", () => {
    expect(koboLabel(500_000)).toBe("₦5,000");
    expect(koboLabel(4_500_000)).toBe("₦45,000");
    expect(koboLabel(0)).toBe("₦0");
  });
});

describe("readIntentStart", () => {
  it("accepts a real payload", () => {
    const start = readIntentStart({
      ok: true,
      reference: "9ja_abc",
      tier: "couple_wedding_pass",
      amount_kobo: 500000,
      email: "ada@example.com",
    });
    expect(start.ok).toBe(true);
    expect(start.amountKobo).toBe(500000);
    expect(start.email).toBe("ada@example.com");
  });

  it("refuses an empty payload without throwing", () => {
    const start = readIntentStart(null);
    expect(start.ok).toBe(false);
    expect(start.reference).toBe("");
    expect(start.error).toMatch(/try again/i);
  });

  it("does not trust an amount of zero", () => {
    expect(readIntentStart({ ok: true, reference: "9ja_x", amount_kobo: 0 }).ok).toBe(false);
  });
});

describe("readIntentStatus", () => {
  it("reads a paid intent", () => {
    const status = readIntentStatus({
      ok: true,
      reference: "9ja_abc",
      tier: "vendor_pro_monthly",
      status: "paid",
      paid_at: "2026-12-04T10:00:00Z",
      entitlement_expires_at: "2027-01-04T10:00:00Z",
    });
    expect(status.status).toBe("paid");
    expect(status.entitlementExpiresAt).toBe("2027-01-04T10:00:00Z");
  });

  it("reports an unknown status as unknown rather than guessing", () => {
    expect(readIntentStatus({ ok: true, status: "refunded" }).status).toBe("unknown");
    expect(readIntentStatus({ ok: false }).error).toMatch(/not found/i);
  });
});

describe("intentOutcomeForEvent", () => {
  it("settles a successful charge", () => {
    const outcome = intentOutcomeForEvent("charge.success", { reference: "9ja_abc", amount: 500000 });
    expect(outcome.action).toBe("settle");
    expect(outcome.amountKobo).toBe(500000);
  });

  it("closes a failed charge", () => {
    const outcome = intentOutcomeForEvent("charge.failed", { reference: "9ja_abc", status: "declined" });
    expect(outcome.action).toBe("fail");
    expect(outcome.message).toContain("declined");
  });

  it("ignores an event with no reference", () => {
    expect(intentOutcomeForEvent("charge.success", {}).action).toBe("ignore");
  });

  it("ignores unrelated events", () => {
    expect(intentOutcomeForEvent("transfer.success", { reference: "9ja_abc" }).action).toBe("ignore");
  });
});
