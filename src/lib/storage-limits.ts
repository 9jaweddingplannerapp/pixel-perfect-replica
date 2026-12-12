/**
 * Upload quotas. The database guard on `storage.objects` (migration `0036`) holds the same
 * numbers; the client checks below give a clear message before a slow upload starts.
 */

/** One file may be this big, in both buckets. */
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

/** Chat images keep their tighter per-file limit. */
export const CHAT_IMAGE_BYTES = 5 * 1024 * 1024;

/** Files allowed in one booking's chat folder. */
export const MESSAGE_IMAGES_PER_BOOKING = 40;

/** Files allowed under one vendor's portfolio folder. */
export const PORTFOLIO_FILES_PER_VENDOR = 60;

/** Images in one portfolio post, free and Pro (mirrors migration `0026`). */
export const PORTFOLIO_PER_POST = 10;
export const PORTFOLIO_PER_POST_PRO = 20;

/** Images across a free vendor's whole portfolio (migration `0036`). */
export const PORTFOLIO_TOTAL_FREE = 15;

export type QuotaVerdict = { ok: true } | { ok: false; reason: string };

/** The first folder segment of an object path: `<booking_id>/<file>` or `<vendor_id>/<file>`. */
export function folderOf(path: string): string {
  return path.split("/")[0] ?? "";
}

export function fileQuota(size: number, capBytes: number = MAX_FILE_BYTES, name = "This file"): QuotaVerdict {
  if (!Number.isFinite(size) || size <= 0) return { ok: false, reason: `${name} is empty.` };
  if (size > capBytes) {
    return { ok: false, reason: `${name} is ${mb(size)} MB. The largest allowed is ${mb(capBytes)} MB.` };
  }
  return { ok: true };
}

export function folderQuota(existing: number, capFiles: number): QuotaVerdict {
  if (existing >= capFiles) {
    return { ok: false, reason: `This folder holds its maximum of ${capFiles} files. Delete an old one before you add more.` };
  }
  return { ok: true };
}

export function portfolioTotalQuota(currentTotal: number, adding: number, pro: boolean): QuotaVerdict {
  if (pro) return { ok: true };
  if (currentTotal + adding > PORTFOLIO_TOTAL_FREE) {
    return {
      ok: false,
      reason: `A free portfolio holds ${PORTFOLIO_TOTAL_FREE} images in total (you have ${currentTotal}). Vendor Pro removes that limit.`,
    };
  }
  return { ok: true };
}

export function mb(bytes: number): string {
  const value = bytes / (1024 * 1024);
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
