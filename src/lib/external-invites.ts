export const INVITE_STATUSES = ["sent", "viewed", "accepted", "declined"] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

export const INVITE_STATUS_LABEL: Record<InviteStatus, string> = {
  sent: "Sent",
  viewed: "Viewed",
  accepted: "Claimed",
  declined: "Declined",
};

export type InviteDraft = {
  category: string;
  vendorName: string;
  vendorEmail: string;
  state: string;
  city?: string;
  budgetAllocated?: number | string;
  message: string;
};

export type InviteResult = { ok: true } | { ok: false; error: string };

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_INVITE_MESSAGE = 10;
export const MAX_INVITE_MESSAGE = 2000;

// Mirrors the checks the mailbox drawer applies before saving to external_vendor_invites.
export function validateInvite(draft: InviteDraft): InviteResult {
  if (!draft.category?.trim()) return { ok: false, error: "Choose the service you need." };
  if (!draft.vendorName?.trim()) return { ok: false, error: "Vendor name is required." };
  if (!EMAIL_PATTERN.test(draft.vendorEmail?.trim() ?? "")) return { ok: false, error: "Enter a valid vendor email address." };
  if (!draft.state?.trim()) return { ok: false, error: "Vendor state is required." };
  const message = draft.message?.trim() ?? "";
  if (message.length < MIN_INVITE_MESSAGE) return { ok: false, error: `Write at least ${MIN_INVITE_MESSAGE} characters so the vendor knows what you need.` };
  if (message.length > MAX_INVITE_MESSAGE) return { ok: false, error: `Keep the message under ${MAX_INVITE_MESSAGE} characters.` };
  if (draft.budgetAllocated !== undefined && draft.budgetAllocated !== "") {
    const budget = Number(draft.budgetAllocated);
    if (!Number.isFinite(budget) || budget < 0) return { ok: false, error: "Budget offered must be zero or more." };
  }
  return { ok: true };
}

/** A deal-token proposal, as returned by the public `get_external_invite` RPC. */
export type InviteProposal = {
  status: InviteStatus | "missing";
  category: string;
  vendorName: string;
  budgetAllocated: number | null;
  weddingDate: string | null;
  coupleNames: string;
  plannerName: string;
  venue: string | null;
  city: string | null;
  state: string | null;
  guestCount: number | null;
  currency: string;
  requirements: string;
  createdAt: string | null;
  claimed: boolean;
};

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function nullableNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

// Normalises the jsonb payload so the landing page never renders `undefined`.
export function readInviteProposal(raw: unknown): InviteProposal | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (p.ok !== true) return null;
  const status = text(p.status, "sent");
  return {
    status: (INVITE_STATUSES as readonly string[]).includes(status) ? (status as InviteStatus) : "missing",
    category: text(p.category, "Service"),
    vendorName: text(p.vendor_name, "there"),
    budgetAllocated: nullableNumber(p.budget_allocated),
    weddingDate: nullableText(p.wedding_date),
    coupleNames: text(p.couple_names, "A couple"),
    plannerName: text(p.planner_name, "A couple"),
    venue: nullableText(p.venue),
    city: nullableText(p.city),
    state: nullableText(p.state),
    guestCount: nullableNumber(p.guest_count),
    currency: text(p.currency, "NGN"),
    requirements: text(p.requirements),
    createdAt: nullableText(p.created_at),
    claimed: p.claimed === true,
  };
}

export type ClaimResult = {
  ok: boolean;
  error?: string;
  vendorId?: string;
  businessName?: string;
  createdProfile: boolean;
  alreadyClaimed: boolean;
};

export function readClaimResult(raw: unknown): ClaimResult {
  if (!raw || typeof raw !== "object") return { ok: false, createdProfile: false, alreadyClaimed: false };
  const r = raw as Record<string, unknown>;
  return {
    ok: r.ok === true,
    error: typeof r.error === "string" ? r.error : undefined,
    vendorId: typeof r.vendor_id === "string" ? r.vendor_id : undefined,
    businessName: typeof r.business_name === "string" ? r.business_name : undefined,
    createdProfile: r.created_profile === true,
    alreadyClaimed: r.already_claimed === true,
  };
}

export type ConversionResult = {
  ok: boolean;
  error?: string;
  bookingId?: string;
  budgetItemId?: string;
  agreedAmount: number | null;
  alreadyConverted: boolean;
};

// The result of accepting a claimed vendor: the booking plus the budget row it synced.
export function readConversionResult(raw: unknown): ConversionResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, agreedAmount: null, alreadyConverted: false };
  }
  const r = raw as Record<string, unknown>;
  return {
    ok: r.ok === true,
    error: typeof r.error === "string" ? r.error : undefined,
    bookingId: typeof r.booking_id === "string" ? r.booking_id : undefined,
    budgetItemId: typeof r.budget_item_id === "string" ? r.budget_item_id : undefined,
    agreedAmount: nullableNumber(r.agreed_amount),
    alreadyConverted: r.already_converted === true,
  };
}

// A new inquiry starts as "sent"; the vendor can move it to viewed and then accept/decline.
export function nextInviteStatuses(status: InviteStatus): InviteStatus[] {
  if (status === "sent") return ["viewed", "accepted", "declined"];
  if (status === "viewed") return ["accepted", "declined"];
  return [];
}
