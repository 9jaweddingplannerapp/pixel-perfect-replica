// Handover links let a planner-created plan be linked to the couple's own account.

export type HandoffPlan = {
  couple_user_id?: string | null;
  handoff_code?: string | null;
  handoff_expires_at?: string | null;
};

export type HandoffState =
  | { status: "claimed" }
  | { status: "pending"; code: string; expiresAt: string }
  | { status: "expired" }
  | { status: "none" };

// Codes are shown in upper case and copied from links with stray characters removed.
export function normalizeHandoffCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function handoffPath(code: string, origin?: string): string {
  const path = `/claim/${normalizeHandoffCode(code)}`;
  if (!origin) return path;
  return `${origin.replace(/\/+$/, "")}${path}`;
}

export function handoffState(plan: HandoffPlan, now: Date = new Date()): HandoffState {
  if (plan.couple_user_id) return { status: "claimed" };
  const code = plan.handoff_code ? normalizeHandoffCode(plan.handoff_code) : "";
  if (!code || !plan.handoff_expires_at) return { status: "none" };
  const expiresAt = plan.handoff_expires_at;
  const expires = new Date(expiresAt).getTime();
  if (!Number.isFinite(expires) || expires <= now.getTime()) return { status: "expired" };
  return { status: "pending", code, expiresAt };
}
