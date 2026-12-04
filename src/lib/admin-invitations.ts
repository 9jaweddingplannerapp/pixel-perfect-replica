/**
 * Invitation plumbing that does not need a database: tokens, the public setup URL, and the
 * shapes returned by the `0032` definer functions. Kept pure so the desk and the setup page
 * agree on what a closed invitation looks like.
 */

export const INVITE_PATH = "/admin-invite";
export const FALLBACK_ORIGIN = "https://9jaweddingplanner.com";

/** A token is `adm_` plus the 32 hex characters of a uuid, but never trust the shape alone. */
export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^adm_[A-Za-z0-9]{16,64}$/.test(value);
}

/** The absolute setup link. `origin` is the running site; production falls back to the brand domain. */
export function inviteUrl(token: string, origin?: string | null): string {
  const base = (origin ?? FALLBACK_ORIGIN).replace(/\/$/, "");
  return `${base}${INVITE_PATH}/${token}`;
}

/** `r***y@gmail.com` — what a stranger with a dead link is allowed to see. */
export function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "the invited address";
  if (name.length <= 2) return `${name[0] ?? ""}***@${domain}`;
  return `${name[0]}***${name[name.length - 1]}@${domain}`;
}

export type InvitePreview =
  | { ok: true; email: string; inviterName: string; expiresAt: string }
  | { ok: false; error: string };

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Reads `get_admin_invitation_preview`; anything unreadable is treated as a dead link. */
export function readInvitePreview(raw: unknown): InvitePreview {
  if (!raw || typeof raw !== "object") return { ok: false, error: "This invitation link is not valid." };
  const row = raw as Record<string, unknown>;
  if (row.ok !== true) {
    return { ok: false, error: str(row.error) || "This invitation link is not valid." };
  }
  const email = str(row.email);
  if (!email) return { ok: false, error: "This invitation link is not valid." };
  return {
    ok: true,
    email,
    inviterName: str(row.inviter_name) || "The platform team",
    expiresAt: str(row.expires_at),
  };
}

export type CreateInviteResult =
  | { ok: true; id: string; email: string; token: string; expiresAt: string }
  | { ok: false; error: string };

/** Reads `admin_create_invitation`. */
export function readCreateInvite(raw: unknown): CreateInviteResult {
  if (!raw || typeof raw !== "object") return { ok: false, error: "The invitation could not be created." };
  const row = raw as Record<string, unknown>;
  const token = str(row.token);
  const id = str(row.id);
  if (row.ok !== true || !isInviteToken(token) || !id) {
    return { ok: false, error: str(row.error) || "The invitation could not be created." };
  }
  return { ok: true, id, email: str(row.email), token, expiresAt: str(row.expires_at) };
}

export type AccountLookup =
  | { ok: true; email: string; exists: boolean; isAdmin: boolean }
  | { ok: false; error: string };

/**
 * Reads `admin_account_lookup` (migration `0033`). The desk asks the database whether an
 * account exists before it tries to promote one, instead of matching the English text of a
 * "No account uses the email" exception.
 */
export function readAccountLookup(raw: unknown): AccountLookup {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Could not check that email address." };
  const row = raw as Record<string, unknown>;
  if (row.ok !== true) return { ok: false, error: str(row.error) || "Could not check that email address." };
  return { ok: true, email: str(row.email), exists: row.exists === true, isAdmin: row.is_admin === true };
}

/** "Expires in 6 days", "Expires today", "Expired 2 days ago". */
export function expiresInLabel(expiresAt: string, now: number = Date.now()): string {
  const end = Date.parse(expiresAt);
  if (!Number.isFinite(end)) return "Expiry unknown";
  const day = 86_400_000;
  const diff = end - now;
  if (diff <= 0) {
    const days = Math.floor(Math.abs(diff) / day);
    if (days >= 1) return `Expired ${days} day${days === 1 ? "" : "s"} ago`;
    return "Expired";
  }
  if (diff < day) return "Expires today";
  const days = Math.floor(diff / day);
  return `Expires in ${days} day${days === 1 ? "" : "s"}`;
}

/** A pending row is only usable while it is still pending and inside its window. */
export function invitationIsLive(status: string, expiresAt: string, now: number = Date.now()): boolean {
  if (status !== "pending") return false;
  const end = Date.parse(expiresAt);
  return Number.isFinite(end) && end > now;
}
