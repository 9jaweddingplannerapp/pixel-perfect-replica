// The "deal-token bridge" for Nigerian wedding vendors: a planner sends a short SMS or
// WhatsApp message carrying a unique RFP link. The vendor taps it, sees the money and the
// brief, and claims the job on the platform. Nothing here sends a message by itself —
// these helpers build the link, the pitch and the deep links the planner's phone opens.
import { money } from "./ng";

export const INVITE_PATH = "/invites";

/** Public, unguessable token. Mirrors the column default in migration 0017. */
export function newInviteToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return "rfp_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function inviteUrl(token: string, origin?: string): string {
  const base = origin ?? (typeof window === "undefined" ? "" : window.location.origin);
  return `${base}${INVITE_PATH}/${encodeURIComponent(token)}`;
}

/** Google Places and hand-entered numbers arrive as +234…, 0803…, 234…, or with spaces. */
export function normaliseNgPhone(raw?: string | null): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("234")) return digits;
  if (digits.length === 11 && digits.startsWith("0")) return `234${digits.slice(1)}`;
  if (digits.length === 10) return `234${digits}`;
  return digits;
}

export function whatsappLink(phone: string | null | undefined, text: string): string {
  const number = normaliseNgPhone(phone);
  const encoded = encodeURIComponent(text);
  return number ? `https://wa.me/${number}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function smsLink(phone: string | null | undefined, text: string): string {
  const number = normaliseNgPhone(phone);
  return `sms:+${number}?body=${encodeURIComponent(text)}`;
}

export type RfpDetails = {
  vendorName: string;
  category: string;
  plannerName: string;
  coupleNames: string;
  weddingDate: string | null;
  location: string;
  budget: number | null;
  currency: string;
  link: string;
};

export function budgetLabel(details: Pick<RfpDetails, "budget" | "currency">): string {
  return details.budget && details.budget > 0 ? money(details.budget, details.currency) : "a budget to agree";
}

/**
 * The SMS alert. Short on purpose: Nigerian SMS gateways bill per segment and vendors
 * read the first line on a lock screen.
 */
export function smsAlert(d: RfpDetails): string {
  const where = d.location ? ` in ${d.location}` : "";
  const when = d.weddingDate ? ` on ${d.weddingDate}` : "";
  const who = d.plannerName ? `${d.plannerName}: ` : "";
  return `${who}${budgetLabel(d)} ${d.category} request${where}${when}. See the brief and accept here: ${d.link}`;
}

/**
 * The pitch a planner pastes into their own WhatsApp. It reads as a professional
 * introduction but still requires the vendor to open the portal link to see the money.
 */
export function rfpPitch(d: RfpDetails): string {
  const where = d.location ? ` at ${d.location}` : "";
  const when = d.weddingDate ? ` on ${d.weddingDate}` : "";
  // The organiser can be an Event Planner or the couple themselves; the pitch works
  // without asserting a planner name the client does not have to hand.
  const intro = d.plannerName
    ? `I'm ${d.plannerName}, planning ${d.coupleNames}'s wedding on 9Ja Wedding Planner.`
    : `I'm planning ${d.coupleNames}'s wedding on 9Ja Wedding Planner.`;
  return [
    `Hello ${d.vendorName},`,
    "",
    intro,
    `We have ${budgetLabel(d)} set aside for ${d.category.toLowerCase()}${where}${when}.`,
    "",
    "Please review the official brief and accept it here so we can lock you into the day-of programme:",
    d.link,
    "",
    "Accepting claims the job, creates your free vendor profile and opens a tracked chat with us.",
  ].join("\n");
}
