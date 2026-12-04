/**
 * Paystack checkout, the parts that are pure. The gateway call itself lives in
 * `src/lib/paystack.functions.ts` and the webhook in `src/routes/api/public/paystack-webhook.ts`,
 * because both need the secret key and one needs Node's crypto.
 *
 * Prices mirror `tier_price_kobo()` (migration `0034`) and `PRICES` in `src/lib/entitlements.ts`.
 */

export type PaystackTier = "couple_wedding_pass" | "vendor_pro_monthly" | "vendor_pro_annual";

export const PAYSTACK_TIERS: PaystackTier[] = ["couple_wedding_pass", "vendor_pro_monthly", "vendor_pro_annual"];

export const TIER_PRICE_KOBO: Record<PaystackTier, number> = {
  couple_wedding_pass: 500_000,
  vendor_pro_monthly: 500_000,
  vendor_pro_annual: 4_500_000,
};

export function isPaystackTier(value: unknown): value is PaystackTier {
  return typeof value === "string" && (PAYSTACK_TIERS as string[]).includes(value);
}

/** Kobo to the naira label the rest of the app prints (₦5,000, not 5000.00). */
export function koboLabel(kobo: number | null | undefined): string {
  const value = Number(kobo ?? 0) / 100;
  if (!Number.isFinite(value) || value <= 0) return "₦0";
  return `₦${value.toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}

export type IntentStart = {
  ok: boolean;
  reference: string;
  tier: PaystackTier | string;
  amountKobo: number;
  email: string;
  error: string;
};

/** The `create_payment_intent()` payload, whatever shape it arrives in. */
export function readIntentStart(raw: unknown): IntentStart {
  const row = (raw ?? {}) as Record<string, unknown>;
  const reference = typeof row.reference === "string" ? row.reference : "";
  const amountKobo = Number(row.amount_kobo ?? 0);
  const tier = typeof row.tier === "string" ? row.tier : "";
  const email = typeof row.email === "string" ? row.email : "";
  const ok = row.ok === true && reference.length > 0 && amountKobo > 0;

  return {
    ok,
    reference,
    tier,
    amountKobo: Number.isFinite(amountKobo) ? amountKobo : 0,
    email,
    error: typeof row.error === "string" ? row.error : ok ? "" : "Could not start the checkout. Try again.",
  };
}

export type CheckoutStart =
  | { ok: true; configured: true; message: string; url: string; reference: string; amountKobo: number }
  | {
      ok: false;
      configured: boolean;
      message: string;
      reference: string;
      amountKobo: number;
      /** A transfer reference an administrator can record if the gateway is unavailable. */
      offline: boolean;
    };

export type IntentStatus = {
  ok: boolean;
  reference: string;
  tier: string;
  status: "pending" | "paid" | "failed" | "abandoned" | "unknown";
  paidAt: string | null;
  entitlementExpiresAt: string | null;
  message: string;
  error: string;
};

/** The `payment_intent_status()` payload. */
export function readIntentStatus(raw: unknown): IntentStatus {
  const row = (raw ?? {}) as Record<string, unknown>;
  const status = typeof row.status === "string" ? row.status : "";
  const known = status === "pending" || status === "paid" || status === "failed" || status === "abandoned";
  return {
    ok: row.ok === true,
    reference: typeof row.reference === "string" ? row.reference : "",
    tier: typeof row.tier === "string" ? row.tier : "",
    status: known ? status : "unknown",
    paidAt: typeof row.paid_at === "string" ? row.paid_at : null,
    entitlementExpiresAt: typeof row.entitlement_expires_at === "string" ? row.entitlement_expires_at : null,
    message: typeof row.message === "string" ? row.message : "",
    error: typeof row.error === "string" ? row.error : row.ok === true ? "" : "That payment reference was not found.",
  };
}

/**
 * What the webhook should do with a Paystack event. `charge.success` settles; an explicit
 * failure closes the intent so the account is not left staring at "pending" forever; anything
 * else (transfer events, subscriptions, the initial charge attempt) is acknowledged and
 * ignored.
 */
export function intentOutcomeForEvent(
  event: string,
  data: { reference?: unknown; status?: unknown; amount?: unknown },
): { action: "settle" | "fail" | "ignore"; reference: string; amountKobo: number; message: string } {
  const reference = typeof data.reference === "string" ? data.reference : "";
  const amountKobo = Number(data.amount ?? 0);
  if (!reference) return { action: "ignore", reference: "", amountKobo: 0, message: "" };

  if (event === "charge.success") {
    return { action: "settle", reference, amountKobo, message: "Paid" };
  }
  if (event === "charge.failed") {
    const message = typeof data.status === "string" ? `Paystack: ${data.status}` : "The card payment failed";
    return { action: "fail", reference, amountKobo, message };
  }
  return { action: "ignore", reference, amountKobo, message: "" };
}
