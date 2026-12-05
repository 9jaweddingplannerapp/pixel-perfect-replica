import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  type CheckoutStart,
  type IntentStatus,
  isPaystackTier,
  readIntentStart,
  readIntentStatus,
} from "@/lib/paystack";

/**
 * Card checkout through Paystack.
 *
 *   desk → create_payment_intent() (amount from the database, never the request)
 *        → Paystack /transaction/initialize (secret key stays on the server)
 *        → hosted page → back to /plans?payment=<reference>
 *        → Paystack webhook verifies its signature and settles the row
 *
 * A missing `PAYSTACK_SECRET_KEY` is not a failure: the intent still exists, so the card shows
 * its reference and the bank-transfer instructions an administrator records at
 * `/admin/entitlements`. Nobody is blocked because a gateway is unfunded — the same rule as
 * Resend and Termii.
 */

function appOrigin(): string {
  const configured = process.env.APP_ORIGIN;
  if (configured) return configured.replace(/\/$/, "");
  try {
    return new URL(getRequest().url).origin;
  } catch {
    return "https://9jaweddingplanner.com";
  }
}

export const startPaystackCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { tier: string }) => {
    if (!isPaystackTier(data?.tier)) throw new Error("Choose a paid tier to check out");
    return { tier: data.tier };
  })
  .handler(async ({ data, context }): Promise<CheckoutStart> => {
    const { supabase } = context;

    const { data: raw, error } = await supabase.rpc("create_payment_intent", { _tier: data.tier });
    if (error) {
      return { ok: false, configured: true, message: error.message, reference: "", amountKobo: 0, offline: false };
    }
    const intent = readIntentStart(raw);
    if (!intent.ok) {
      return { ok: false, configured: true, message: intent.error, reference: "", amountKobo: 0, offline: false };
    }

    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
      return {
        ok: false,
        configured: false,
        message:
          "Card checkout is not configured on this deployment. Pay by transfer and quote the reference below, or email the platform team.",
        reference: intent.reference,
        amountKobo: intent.amountKobo,
        offline: true,
      };
    }
    if (!intent.email) {
      return {
        ok: false,
        configured: true,
        message: "Your account has no email address, which Paystack requires. Add one, or pay by transfer.",
        reference: intent.reference,
        amountKobo: intent.amountKobo,
        offline: true,
      };
    }

    const callback = `${appOrigin()}/plans?payment=${encodeURIComponent(intent.reference)}`;

    try {
      const response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: intent.email,
          amount: intent.amountKobo,
          currency: "NGN",
          reference: intent.reference,
          callback_url: callback,
          metadata: { tier: intent.tier, reference: intent.reference },
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; access_code?: string };
      };
      const url = body.data?.authorization_url;
      const accessCode = body.data?.access_code;
      if (!response.ok || body.status !== true || !url || !accessCode) {
        return {
          ok: false,
          configured: true,
          message:
            body.message ??
            (response.ok
              ? "Paystack returned an incomplete checkout response. Try again, or pay by transfer."
              : `Paystack refused the checkout (${response.status}). Try again, or pay by transfer.`),
          reference: intent.reference,
          amountKobo: intent.amountKobo,
          offline: true,
        };
      }

      await supabase.rpc("attach_payment_intent_link", {
        _reference: intent.reference,
        _url: url,
        _access_code: accessCode,
      });

      return {
        ok: true,
        configured: true,
        message: "Opening the secure Paystack page…",
        url,
        reference: intent.reference,
        amountKobo: intent.amountKobo,
      };
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      return {
        ok: false,
        configured: true,
        message: `Could not reach Paystack: ${message}. Try again, or pay by transfer.`,
        reference: intent.reference,
        amountKobo: intent.amountKobo,
        offline: true,
      };
    }
  });

/**
 * Read one checkout's state. The return page polls this instead of assuming the webhook has
 * already run. Settlement is never done here: only the signature-verified webhook may mark a
 * payment paid (migration `0034`).
 */
export const getPaymentIntentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { reference: string }) => {
    if (!data?.reference || data.reference.length < 8 || data.reference.length > 80) {
      throw new Error("Invalid payment reference");
    }
    return { reference: data.reference };
  })
  .handler(async ({ data, context }): Promise<IntentStatus> => {
    const { data: raw, error } = await context.supabase.rpc("payment_intent_status", { _reference: data.reference });
    if (error) {
      return {
        ok: false,
        reference: data.reference,
        tier: "",
        status: "unknown",
        paidAt: null,
        entitlementExpiresAt: null,
        message: "",
        error: error.message,
      };
    }
    return readIntentStatus(raw);
  });
