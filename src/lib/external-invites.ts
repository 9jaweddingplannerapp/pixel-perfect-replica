export const INVITE_STATUSES = ["sent", "viewed", "accepted", "declined"] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

export const INVITE_STATUS_LABEL: Record<InviteStatus, string> = {
  sent: "Sent",
  viewed: "Viewed",
  accepted: "Accepted",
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

// A new inquiry starts as "sent"; the vendor can move it to viewed and then accept/decline.
export function nextInviteStatuses(status: InviteStatus): InviteStatus[] {
  if (status === "sent") return ["viewed", "accepted", "declined"];
  if (status === "viewed") return ["accepted", "declined"];
  return [];
}
