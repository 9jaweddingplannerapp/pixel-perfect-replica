export type MilestoneKind = "deposit" | "milestone" | "balance";

export const MILESTONE_KINDS: { id: MilestoneKind; label: string }[] = [
  { id: "deposit", label: "Deposit" },
  { id: "milestone", label: "Milestone" },
  { id: "balance", label: "Balance" },
];

export type PaymentMilestone = {
  id: string;
  label: string;
  kind: MilestoneKind;
  amount: number | string;
  paid: number | string;
  due_date: string | null;
  paid_at?: string | null;
  sort?: number;
};

export type MilestoneState = "Paid" | "Part-paid" | "Overdue" | "Due";

/** Paid wins over overdue so a settled milestone never looks late. */
export function milestoneState(
  row: { amount: number | string; paid: number | string; due_date: string | null },
  todayISO = new Date().toISOString().slice(0, 10),
): MilestoneState {
  const amount = Number(row.amount ?? 0);
  const paid = Number(row.paid ?? 0);
  if (amount > 0 && paid >= amount) return "Paid";
  if (row.due_date && row.due_date < todayISO) return "Overdue";
  if (paid > 0) return "Part-paid";
  return "Due";
}

export function scheduleTotals(rows: PaymentMilestone[]) {
  let scheduled = 0;
  let received = 0;
  for (const row of rows) {
    scheduled += Number(row.amount ?? 0);
    received += Number(row.paid ?? 0);
  }
  return { scheduled, received, outstanding: Math.max(0, scheduled - received) };
}

export type MilestoneDraft = {
  label: string;
  kind: MilestoneKind;
  amount: number;
  due_date: string | null;
  sort: number;
};

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Two weeks before the wedding, but never in the past — the progress payment is due then. */
export function progressDueDate(weddingDate: string | null, todayISO: string): string | null {
  if (!weddingDate) return null;
  const beforeWedding = addDays(weddingDate, -14);
  return beforeWedding > todayISO ? beforeWedding : todayISO;
}

/**
 * The Nigerian milestone split — 50% procurement deposit, 30% progress payment, 20% completion
 * balance. The last share absorbs rounding so the three always add up to the agreed fee.
 * Mirrors `seed_booking_milestones()` in migration `0022`; change both together.
 */
export function seedSchedule(
  agreedFee: number | string | null | undefined,
  weddingDate: string | null,
  todayISO = new Date().toISOString().slice(0, 10),
): MilestoneDraft[] {
  const total = Math.max(0, Math.round(Number(agreedFee ?? 0)));
  const deposit = Math.round(total * 0.5);
  const progress = Math.round(total * 0.3);
  return [
    { label: "Procurement deposit · 50%", kind: "deposit", amount: deposit, due_date: todayISO, sort: 1 },
    { label: "Progress payment · 30%", kind: "milestone", amount: progress, due_date: progressDueDate(weddingDate, todayISO), sort: 2 },
    { label: "Completion balance · 20%", kind: "balance", amount: total - deposit - progress, due_date: weddingDate, sort: 3 },
  ];
}
