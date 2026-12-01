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

/**
 * The default Nigerian split: half on booking, half before the wedding. Rounded so the two
 * milestones always add up to the agreed fee exactly.
 */
export function seedSchedule(
  agreedFee: number | string | null | undefined,
  weddingDate: string | null,
  todayISO = new Date().toISOString().slice(0, 10),
): MilestoneDraft[] {
  const total = Math.max(0, Math.round(Number(agreedFee ?? 0)));
  const deposit = Math.round(total * 0.5);
  return [
    { label: "Deposit (50%)", kind: "deposit", amount: deposit, due_date: todayISO, sort: 1 },
    { label: "Balance (50%)", kind: "balance", amount: total - deposit, due_date: weddingDate, sort: 2 },
  ];
}
