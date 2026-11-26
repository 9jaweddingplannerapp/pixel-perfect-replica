import { paymentState } from "@/lib/budget";
import { money } from "@/lib/ng";

export type PaymentRow = { id: string; label: string; detail?: string | null; agreed: number; received: number };

export function PaymentBadge({ agreed, received }: { agreed: number; received: number }) {
  const state = paymentState(agreed, received);
  const tone =
    state === "Fully cleared"
      ? "bg-accent text-accent-foreground"
      : state === "Deposit made"
        ? "bg-secondary text-secondary-foreground"
        : "bg-muted text-muted-foreground";
  return <span className={`rounded-full px-2 py-0.5 text-xs ${tone}`}>{state}</span>;
}

// Visual payment tracker used on both the couple's overview and the vendor dashboard.
export function PaymentTracker({
  title = "Payment tracker",
  rows,
  currency = "NGN",
  empty = "No payment records yet.",
}: {
  title?: string;
  rows: PaymentRow[];
  currency?: string;
  empty?: string;
}) {
  const agreed = rows.reduce((s, r) => s + Number(r.agreed || 0), 0);
  const received = rows.reduce((s, r) => s + Number(r.received || 0), 0);
  const outstanding = Math.max(0, agreed - received);
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <PaymentBadge agreed={agreed} received={received} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {[
          ["Agreed fees", agreed],
          ["Amount received", received],
          ["Outstanding", outstanding],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-xl bg-secondary/50 p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-display text-xl font-semibold">{money(value as number, currency)}</p>
          </div>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{r.label}</p>
                <PaymentBadge agreed={Number(r.agreed)} received={Number(r.received)} />
              </div>
              {r.detail && <p className="text-xs text-muted-foreground">{r.detail}</p>}
              <p className="mt-1 text-sm">
                {money(Number(r.received), currency)} of {money(Number(r.agreed), currency)}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Payments are self-reported and not independently verified.</p>
    </section>
  );
}
