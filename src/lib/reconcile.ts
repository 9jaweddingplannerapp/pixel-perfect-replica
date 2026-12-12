/**
 * Paystack reconciliation: which paid checkouts never became a tier. The webhook is the only
 * writer, so a delivery that never landed leaves a `paid` intent and no entitlement — money
 * in, nothing granted. The admin desk shows exactly those rows.
 */

export type PaymentIntent = {
  reference: string;
  user_id: string;
  tier: string;
  amount_kobo: number;
  status: string;
  paid_at?: string | null;
  created_at?: string | null;
};

export type EntitlementRef = { payment_reference?: string | null };

export type Reconciliation = {
  /** Paid, but no entitlement row carries the reference. */
  paidNotGranted: PaymentIntent[];
  paidAndGranted: number;
  pending: number;
  failed: number;
  abandoned: number;
};

export function reconcilePayments(
  intents: PaymentIntent[] | null | undefined,
  entitlements: EntitlementRef[] | null | undefined,
): Reconciliation {
  const granted = new Set(
    (entitlements ?? []).map((e) => e.payment_reference).filter((r): r is string => typeof r === "string" && r.length > 0),
  );
  const out: Reconciliation = { paidNotGranted: [], paidAndGranted: 0, pending: 0, failed: 0, abandoned: 0 };
  for (const intent of intents ?? []) {
    if (intent.status === "paid") {
      if (granted.has(intent.reference)) out.paidAndGranted += 1;
      else out.paidNotGranted.push(intent);
    } else if (intent.status === "pending") out.pending += 1;
    else if (intent.status === "failed") out.failed += 1;
    else out.abandoned += 1;
  }
  return out;
}

/** Kobo to naira, for the desk label. */
export function koboToNaira(kobo: number): number {
  return Math.round(kobo) / 100;
}

/** One line the admin can act on. */
export function reconciliationHint(result: Reconciliation): string {
  if (result.paidNotGranted.length === 0) return "Every paid checkout has a tier recorded against it.";
  const n = result.paidNotGranted.length;
  return `${n} paid ${n === 1 ? "checkout has" : "checkouts have"} no tier recorded. Open the account and record the reference, or refund it.`;
}
