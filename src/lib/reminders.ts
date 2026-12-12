/**
 * The due-date rules behind the hourly reminder sweep (`send_due_reminders()` in migration
 * `0036`). Pure, so the SQL, the docs and these tests share one definition of "soon" and
 * "late".
 */

/** A milestone this many days ahead or fewer gets its first nudge. */
export const PAYMENT_SOON_DAYS = 3;

/** A late milestone is reminded for this many days, then left to the dashboard. */
export const PAYMENT_LATE_DAYS = 30;

/** An appointment inside this window gets its reminder. */
export const APPOINTMENT_SOON_HOURS = 24;

export type PaymentReminderState = "soon" | "late" | null;

const DAY_MS = 86_400_000;

/** Days since the epoch for a `YYYY-MM-DD` date, in UTC. `null` when unreadable. */
export function dayNumber(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(time) ? Math.floor(time / DAY_MS) : null;
}

export function todayNumber(now: Date = new Date()): number {
  return Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / DAY_MS);
}

/**
 * Whether a milestone needs a nudge: close, or late but still recent, and never when it is
 * already paid in full or the amount is zero.
 */
export function paymentReminderState(
  dueDate: string | null | undefined,
  paid: number,
  amount: number,
  now: Date = new Date(),
): PaymentReminderState {
  if (!(amount > 0) || paid >= amount) return null;
  const due = dayNumber(dueDate);
  if (due === null) return null;
  const today = todayNumber(now);
  const days = due - today;
  if (days < 0) return days >= -PAYMENT_LATE_DAYS ? "late" : null;
  return days <= PAYMENT_SOON_DAYS ? "soon" : null;
}

/** True while an appointment is ahead of us and inside the reminder window. */
export function appointmentReminderDue(startsAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!startsAt) return false;
  const start = new Date(startsAt).getTime();
  if (!Number.isFinite(start)) return false;
  const diff = start - now.getTime();
  return diff > 0 && diff <= APPOINTMENT_SOON_HOURS * 3_600_000;
}

/**
 * The key that makes one reminder per milestone / appointment. It carries the date so a
 * rescheduled appointment or a moved due date can remind again, and it never repeats within
 * the same occurrence.
 */
export function reminderDedupeKey(kind: "payment" | "appointment", id: string, at: string | null | undefined, userId: string): string {
  const stamp = (at ?? "").slice(0, kind === "appointment" ? 16 : 10);
  const prefix = kind === "payment" ? "pay" : "appt-soon";
  return `${prefix}:${id}:${stamp}:${userId}`;
}
