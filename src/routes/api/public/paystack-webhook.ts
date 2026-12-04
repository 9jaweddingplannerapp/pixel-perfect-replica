import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Database } from "@/integrations/supabase/types";
import { intentOutcomeForEvent, readIntentStatus } from "@/lib/paystack";

/**
 * Paystack webhook — the only path that may mark a checkout paid.
 *
 * Paystack signs the raw body with the account's secret key (`x-paystack-signature`, HMAC
 * SHA-512). That signature is what makes this endpoint trusted: a browser cannot produce it,
 * so `settle_payment_intent()` is revoked from `anon` and `authenticated` and called here with
 * the service-role key after the signature matches.
 *
 * It answers 200 for events it does not handle (Paystack retries anything else forever) and
 * 503 when the deployment has no keys configured, so monitoring can see the misconfiguration
 * instead of the platform silently never granting a paid tier.
 */

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function signatureMatches(secret: string, raw: string, header: string | null): boolean {
  if (!header) return false;
  const expected = createHmac("sha512", secret).update(raw).digest("hex");
  const given = header.trim().toLowerCase();
  if (given.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(given, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.PAYSTACK_SECRET_KEY;
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const url = process.env.SUPABASE_URL;
        if (!secret || !serviceKey || !url) {
          console.error("[paystack-webhook] missing PAYSTACK_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY or SUPABASE_URL");
          return json({ ok: false, error: "Payments are not configured on this deployment" }, 503);
        }

        const raw = await request.text();
        if (!signatureMatches(secret, raw, request.headers.get("x-paystack-signature"))) {
          return json({ ok: false, error: "Invalid signature" }, 401);
        }

        let event: { event?: string; data?: { reference?: unknown; status?: unknown; amount?: unknown } };
        try {
          event = JSON.parse(raw);
        } catch {
          return json({ ok: false, error: "Invalid JSON" }, 400);
        }

        const outcome = intentOutcomeForEvent(event.event ?? "", event.data ?? {});
        if (outcome.action === "ignore") return json({ ok: true, ignored: true });

        // Service role only: the settle function has no grant for end users at all.
        const admin = createClient<Database>(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        if (outcome.action === "fail") {
          await admin
            .from("payment_intents")
            .update({ status: "failed", gateway_message: outcome.message })
            .eq("reference", outcome.reference)
            .eq("status", "pending");
          return json({ ok: true, failed: true });
        }

        const { data, error } = await admin.rpc("settle_payment_intent", {
          _reference: outcome.reference,
          _paid_amount_kobo: outcome.amountKobo,
          _gateway_message: outcome.message,
        });
        if (error) {
          console.error("[paystack-webhook] settle failed", error.message);
          return json({ ok: false, error: error.message }, 500);
        }
        return json({ ok: true, result: readIntentStatus(data) });
      },
    },
  },
});
