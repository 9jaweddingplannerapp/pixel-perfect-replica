/**
 * The words and file shape around the data-rights functions (`export_my_data()` and
 * `delete_my_account()` in migration `0036`). Pure, so the settings screen and its tests
 * share one rule.
 */

/** The typed word that arms the delete button. Nothing is deleted without it. */
export const DELETE_PHRASE = "DELETE";

export function confirmsDeletion(value: string): boolean {
  return value.trim().toUpperCase() === DELETE_PHRASE;
}

/** A stable, filesystem-safe name for the JSON export. */
export function exportFileName(now: Date = new Date(), email?: string | null): string {
  const stamp = now.toISOString().slice(0, 10);
  const who = (email ?? "").split("@")[0].replace(/[^a-z0-9._-]/gi, "-").slice(0, 40);
  return who ? `9ja-account-${who}-${stamp}.json` : `9ja-account-${stamp}.json`;
}

/** What the export contains, in words, so nobody downloads it expecting something else. */
export const EXPORT_SUMMARY = [
  "Your profile, sign-in email and workspace roles",
  "Wedding plans you own or plan, with their budgets, guests and timeline",
  "Bookings you are part of, with their payment milestones",
  "Your vendor profile, portfolio captions and service list",
  "Paid tiers and card checkouts",
  "Notifications, your last 500 messages and the alerts emailed to you",
];

/** Shown next to the delete button. */
export const DELETE_WARNING =
  "Closing your account erases your plans, bookings, requests and messages. This cannot be undone. The last administrator cannot close their own account.";

/** A readable size for a downloaded export. */
export function readableBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
