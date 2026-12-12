import { describe, expect, it } from "vitest";
import { koboToNaira, reconcilePayments, reconciliationHint, type PaymentIntent } from "./reconcile";

const intent = (over: Partial<PaymentIntent>): PaymentIntent => ({
  reference: "9ja_1",
  user_id: "u1",
  tier: "vendor_pro_monthly",
  amount_kobo: 500_000,
  status: "paid",
  ...over,
});

describe("reconcilePayments", () => {
  it("flags a paid checkout with no entitlement", () => {
    const result = reconcilePayments([intent({})], []);
    expect(result.paidNotGranted).toHaveLength(1);
    expect(result.paidAndGranted).toBe(0);
    expect(reconciliationHint(result)).toContain("no tier recorded");
  });

  it("matches on the payment reference", () => {
    const result = reconcilePayments(
      [intent({ reference: "9ja_a" }), intent({ reference: "9ja_b" })],
      [{ payment_reference: "9ja_b" }],
    );
    expect(result.paidAndGranted).toBe(1);
    expect(result.paidNotGranted.map((i) => i.reference)).toEqual(["9ja_a"]);
  });

  it("counts the other statuses apart", () => {
    const result = reconcilePayments(
      [
        intent({ reference: "p", status: "pending" }),
        intent({ reference: "f", status: "failed" }),
        intent({ reference: "x", status: "abandoned" }),
      ],
      [],
    );
    expect(result).toMatchObject({ pending: 1, failed: 1, abandoned: 1 });
    expect(reconciliationHint(result)).toBe("Every paid checkout has a tier recorded against it.");
  });

  it("handles empty input", () => {
    expect(reconcilePayments(null, null)).toEqual({
      paidNotGranted: [],
      paidAndGranted: 0,
      pending: 0,
      failed: 0,
      abandoned: 0,
    });
  });

  it("converts kobo to naira", () => {
    expect(koboToNaira(500_000)).toBe(5000);
    expect(koboToNaira(4_500_000)).toBe(45_000);
  });
});
