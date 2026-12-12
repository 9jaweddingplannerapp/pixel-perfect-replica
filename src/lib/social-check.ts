/**
 * Server-side link checking for a vendor profile (migration `0036`,
 * `record_vendor_link_checks()`). A link that never loads should not count as proof of a
 * business, so the checker fetches each saved link and keeps the last result.
 */

import { normalizeSocialLink } from "@/lib/vendor-verification";

export type LinkCheck = { url: string; reachable: boolean; status: number | null };

/** Only http(s) links are fetched; anything else is skipped, never guessed. */
export function isCheckableLink(raw: string): boolean {
  const normalized = normalizeSocialLink(raw);
  if (!normalized) return false;
  try {
    const url = new URL(normalized);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function checkableLinks(links: string[] | null | undefined): string[] {
  const seen = new Set<string>();
  for (const raw of links ?? []) {
    const normalized = normalizeSocialLink(raw);
    if (normalized && isCheckableLink(normalized)) seen.add(normalized);
  }
  return Array.from(seen).slice(0, 6);
}

/** A link "answers" when the host replied at all, even with 401 or 403 (a private profile). */
export function reachableStatus(status: number | null | undefined): boolean {
  if (status === null || status === undefined) return false;
  if (status >= 200 && status < 400) return true;
  return status === 401 || status === 403 || status === 429;
}

export type CheckSummary = { checked: number; reachable: number; failing: string[] };

export function summariseChecks(checks: LinkCheck[] | null | undefined): CheckSummary {
  const list = checks ?? [];
  const failing = list.filter((c) => !c.reachable).map((c) => c.url);
  return { checked: list.length, reachable: list.length - failing.length, failing };
}

/** Shown on the vendor profile and the admin desk. */
export function checkVerdict(summary: CheckSummary): string {
  if (summary.checked === 0) return "No links checked yet. Save a social or website link, then run a check.";
  if (summary.failing.length === 0) return `All ${summary.checked} links answered when checked.`;
  return `${summary.failing.length} of ${summary.checked} links did not answer. Fix or remove them.`;
}
