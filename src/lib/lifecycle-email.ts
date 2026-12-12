/**
 * The words in a lifecycle email: a booking request, an accept/decline, an appointment change
 * or a new chat message. Pure, so the server function that sends it and its tests share one
 * source of truth.
 *
 * The link is always inside the app (`/plans/<id>/bookings` or `/vendor`), never a public
 * token, and every message says money moves directly between the couple and the vendor.
 */
import { emailHtml, escapeHtml } from "@/lib/communications";

export type LifecycleKind = "booking" | "cancellation" | "appointment" | "message";

export const LIFECYCLE_KINDS: LifecycleKind[] = ["booking", "cancellation", "appointment", "message"];

export function isLifecycleKind(value: unknown): value is LifecycleKind {
  return typeof value === "string" && (LIFECYCLE_KINDS as string[]).includes(value);
}

export type Participant = {
  user_id: string;
  email: string;
  full_name: string;
  side: string;
};

export type EmailInput = {
  kind: LifecycleKind;
  bookingId: string;
  /** The plan or booking label shown in the subject: "Tunde & Simi". */
  coupleNames: string;
  service: string;
  vendorName: string;
  /** The signed-in account that caused the event, by display name. */
  actorName: string;
  /** What happened, in the actor's own words where there is one: a decline note, a message body. */
  detail?: string;
  /** The absolute in-app link the recipient should open. */
  link: string;
  /** Where a reply to the alert lands: support, never the other party. */
  replyTo?: string;
};

/** Where to point an alert so one tap opens the exact booking or appointment. */
export type LifecycleTarget = {
  origin: string;
  side: "vendor" | "couple" | "planner";
  kind: LifecycleKind;
  planId?: string | null;
  bookingId?: string | null;
  appointmentId?: string | null;
};

/**
 * A deep link into the app, never a public token. The vendor studio and the couple's plan
 * both accept a query parameter that selects the item, and an unknown parameter is ignored,
 * so an old link still lands on a working page.
 */
export function lifecycleLink(target: LifecycleTarget): string {
  const origin = target.origin.replace(/\/$/, "");
  const booking = target.bookingId ? `booking=${encodeURIComponent(target.bookingId)}` : "";
  const appointment = target.appointmentId ? `appointment=${encodeURIComponent(target.appointmentId)}` : "";
  const isAppointment = target.kind === "appointment";

  if (target.side === "vendor") {
    const tab = isAppointment ? "calendar" : target.kind === "message" ? "bookings" : "bookings";
    const params = [appointment, booking].filter(Boolean).join("&");
    return `${origin}/vendor?tab=${tab}${params ? `&${params}` : ""}`;
  }

  const plan = (target.planId ?? "").replace(/[^0-9a-f-]/gi, "");
  const params = [appointment, booking].filter(Boolean).join("&");
  if (!plan) return `${origin}/plans`;
  return `${origin}/plans/${plan}/${isAppointment ? "calendar" : "bookings"}${params ? `?${params}` : ""}`;
}

/**
 * Chat is the one event a person can generate every few seconds, so it gets its own rule: the
 * other side is emailed once per unread batch. `unread` counts the messages they have not opened
 * (including the one just sent, which is unread by definition), so a single unread message means
 * this is the first one they have missed and the alert is due; two or more means they already
 * have an alert waiting and the rest stay in the app. Booking and appointment alerts are not
 * throttled — those are rare and each one matters.
 */
export function shouldAlertChat(unread: number): boolean {
  return unread <= 1;
}

/** Everyone on the booking except the account that did it. Never the actor's own inbox. */
export function lifecycleRecipients(contacts: Participant[], actorId: string | null | undefined): Participant[] {
  return (contacts ?? [])
    .filter((c) => c && c.user_id && c.user_id !== actorId && typeof c.email === "string" && c.email.includes("@"))
    .slice(0, 4);
}

const KIND_SUBJECT: Record<LifecycleKind, (input: EmailInput) => string> = {
  booking: (i) => `Booking update — ${i.service} for ${i.coupleNames}`,
  cancellation: (i) => `Cancellation — ${i.service} for ${i.coupleNames}`,
  appointment: (i) => `Appointment update — ${i.service} for ${i.coupleNames}`,
  message: (i) => `New message about ${i.service} — ${i.coupleNames}`,
};

const KIND_OPENER: Record<LifecycleKind, (input: EmailInput) => string> = {
  booking: (i) => `${i.actorName} updated your booking with ${i.vendorName} for ${i.service}.`,
  cancellation: (i) => `${i.actorName} cancelled the booking with ${i.vendorName} for ${i.service}.`,
  appointment: (i) => `${i.actorName} changed an appointment with ${i.vendorName} for ${i.service}.`,
  message: (i) => `${i.actorName} sent you a message about ${i.service} with ${i.vendorName}.`,
};

export function lifecycleEmail(input: EmailInput): { subject: string; body: string; html: string } {
  const subject = KIND_SUBJECT[input.kind](input);
  const opener = KIND_OPENER[input.kind](input);
  const detail = (input.detail ?? "").trim();
  const detailBlock =
    input.kind === "message" && detail
      ? `\n\nThey wrote:\n"${detail.slice(0, 400)}${detail.length > 400 ? "…" : ""}"`
      : detail
        ? `\n\nNote: ${detail.slice(0, 400)}`
        : "";

  const reply = (input.replyTo ?? "").trim();
  const replyBlock = reply ? `\n\nQuestions? Reply to this email and it reaches ${reply}.` : "";

  const body = `${opener}${detailBlock}

Open it here:
${input.link}${replyBlock}

This is an automatic alert from 9Ja Wedding Planner because you are part of this booking. Money moves directly between you and the other party — the platform never holds or releases funds.`;

  // `emailHtml` escapes every block, so a vendor's note or a chat message cannot inject markup.
  return { subject, body, html: emailHtml(body, {}) };
}

/** A one-line preview for a log or a test, never the whole body. */
export function lifecyclePreview(body: string): string {
  return escapeHtml(body.split("\n")[0] ?? "").slice(0, 140);
}
