import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  type LifecycleKind,
  type Participant,
  isLifecycleKind,
  lifecycleEmail,
  lifecycleLink,
  lifecycleRecipients,
  shouldAlertChat,
} from "@/lib/lifecycle-email";
import { RATE_LIMITS, retryHint } from "@/lib/rate-limit";

/**
 * Transactional lifecycle email (migration `0035`).
 *
 * The account that caused the event sends it: the couple who requested a booking, the vendor
 * who accepted, whoever moved an appointment or posted a message. That keeps the delivery
 * honest — no cron job reading other people's data — and it still reaches the other side when
 * they are offline, which is the point.
 *
 * Safety rails, all on the server:
 *   - the recipient list comes from `booking_participant_contacts()`, never the request, and
 *     the actor is always removed;
 *   - one row per (event, recipient) in `email_outbox`, so a retry or a double click cannot
 *     mail twice;
 *   - the link is an in-app path, never a public token;
 *   - a missing `RESEND_API_KEY` records a `skipped` row and returns `configured: false`.
 */

export type LifecycleDelivery = {
  ok: boolean;
  configured: boolean;
  delivered: number;
  skipped: number;
  message: string;
};

function appOrigin(): string {
  const configured = process.env.APP_ORIGIN;
  return (configured ?? "https://9jaweddingplanner.com").replace(/\/$/, "");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const sendLifecycleEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { bookingId: string; kind: string; dedupeKey: string; detail?: string; appointmentId?: string }) => {
    if (!data?.bookingId || !UUID.test(data.bookingId)) {
      throw new Error("Invalid booking");
    }
    if (!isLifecycleKind(data.kind)) throw new Error("Unknown alert type");
    if (!data.dedupeKey || data.dedupeKey.length < 4 || data.dedupeKey.length > 120) {
      throw new Error("Invalid alert key");
    }
    const appointmentId = data.appointmentId && UUID.test(data.appointmentId) ? data.appointmentId : undefined;
    return { ...data, appointmentId, kind: data.kind as LifecycleKind, detail: (data.detail ?? "").slice(0, 400) };
  })
  .handler(async ({ data, context }): Promise<LifecycleDelivery> => {
    const { supabase, userId } = context;

    // One account cannot burn the email quota with a script: 20 alerts in ten minutes.
    const rule = RATE_LIMITS.lifecycleEmail;
    const { data: allowed, error: limitError } = await supabase.rpc("rate_limit_hit", {
      _bucket: rule.bucket,
      _subject: null,
      _max: rule.max,
      _window_seconds: rule.windowSeconds,
    });
    if (limitError) {
      return { ok: false, configured: true, delivered: 0, skipped: 0, message: limitError.message };
    }
    if (allowed !== true) {
      return { ok: false, configured: true, delivered: 0, skipped: 0, message: `${rule.message} ${retryHint(rule)}` };
    }

    // RLS only returns a booking the caller is part of, so this is also the access check.
    const { data: booking, error } = await supabase
      .from("bookings")
      .select("id, plan_id, service, couple_names, vendor_id")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (error) return { ok: false, configured: true, delivered: 0, skipped: 0, message: error.message };
    if (!booking) return { ok: false, configured: true, delivered: 0, skipped: 0, message: "That booking was not found." };

    const { data: vendor } = await supabase
      .from("vendors")
      .select("business_name")
      .eq("id", booking.vendor_id)
      .maybeSingle();

    const { data: contactRows, error: contactError } = await supabase.rpc("booking_participant_contacts", {
      _booking: data.bookingId,
    });
    if (contactError) {
      return { ok: false, configured: true, delivered: 0, skipped: 0, message: contactError.message };
    }

    const { data: me } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
    const actorName = (me?.full_name ?? "").trim() || "The other party";
    const recipients = lifecycleRecipients((contactRows ?? []) as Participant[], userId);
    if (recipients.length === 0) {
      return { ok: true, configured: true, delivered: 0, skipped: 0, message: "Nobody else on this booking has an email address." };
    }

    const configured = !!process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM ?? "9Ja Wedding Planner <hello@9jaweddingplanner.com>";
    // A reply must reach support, never the other party on the booking.
    const replyTo = process.env.RESEND_REPLY_TO?.trim() || "9jaweddingplanner@gmail.com";
    let delivered = 0;
    let skipped = 0;
    let throttled = 0;
    let lastError = "";
    // Captured outside the closure: `booking` is narrowed above, the helper below is not.
    const bookingId = booking.id;

    /** How many messages this recipient has not opened, including the one just sent. */
    async function unreadChatFor(recipientId: string): Promise<{ count: number; error: string }> {
      const { count, error } = await supabase
        .from("booking_messages")
        .select("id", { count: "exact", head: true })
        .eq("booking_id", bookingId)
        .neq("sender_id", recipientId)
        .is("read_at", null);
      return { count: count ?? 0, error: error?.message ?? "" };
    }

    for (const recipient of recipients) {
      // One chat alert per unread batch: the first message they have missed is emailed, the rest
      // wait in the app. Without this a live conversation would mail a person on every line.
      if (data.kind === "message") {
        const unread = await unreadChatFor(recipient.user_id);
        if (unread.error) {
          // Read state unknown — stay quiet rather than risk mailing on every message.
          lastError = unread.error;
          continue;
        }
        if (!shouldAlertChat(unread.count)) {
          throttled += 1;
          continue;
        }
      }

      const link = lifecycleLink({
        origin: appOrigin(),
        side: recipient.side === "vendor" ? "vendor" : recipient.side === "planner" ? "planner" : "couple",
        kind: data.kind,
        planId: booking.plan_id,
        bookingId: booking.id,
        appointmentId: data.appointmentId,
      });
      const mail = lifecycleEmail({
        kind: data.kind,
        bookingId: booking.id,
        coupleNames: booking.couple_names ?? "the wedding",
        service: booking.service ?? "your booking",
        vendorName: vendor?.business_name ?? "the vendor",
        actorName,
        detail: data.detail,
        link,
        replyTo,
      });
      const dedupe = `${data.dedupeKey}:${recipient.user_id}`;

      const { data: claimed, error: claimError } = await supabase.rpc("log_lifecycle_email", {
        _recipient: recipient.user_id,
        _booking: booking.id,
        _kind: data.kind,
        _dedupe: dedupe,
        _to: recipient.email,
        _subject: mail.subject,
        _body: mail.body,
        _link: link,
      });
      if (claimError) {
        lastError = claimError.message;
        continue;
      }
      if (claimed !== true) {
        skipped += 1;
        continue;
      }

      if (!configured) {
        await supabase.rpc("finish_lifecycle_email", { _dedupe: dedupe, _status: "skipped", _error: "Resend is not configured" });
        skipped += 1;
        continue;
      }

      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from,
            to: [recipient.email],
            reply_to: replyTo,
            subject: mail.subject,
            html: mail.html,
            text: mail.body,
          }),
        });
        const body = (await response.json().catch(() => ({}))) as { message?: string };
        if (!response.ok) {
          const message = body.message ?? `The email provider refused the message (${response.status})`;
          await supabase.rpc("finish_lifecycle_email", { _dedupe: dedupe, _status: "failed", _error: message });
          lastError = message;
          continue;
        }
        await supabase.rpc("finish_lifecycle_email", { _dedupe: dedupe, _status: "sent" });
        delivered += 1;
      } catch (error) {
        const message = String((error as Error)?.message ?? error);
        await supabase.rpc("finish_lifecycle_email", { _dedupe: dedupe, _status: "failed", _error: message });
        lastError = message;
      }
    }

    return {
      ok: delivered > 0 || throttled > 0 || (configured && skipped === 0),
      configured,
      delivered,
      skipped,
      message: !configured
        ? "Email delivery is not configured on this deployment — the in-app notification still went out."
        : delivered > 0
          ? `Alerted ${delivered} ${delivered === 1 ? "person" : "people"} by email.`
          : throttled > 0
            ? "No email sent — they already have an unread message alert for this booking."
            : lastError || "No alert was sent.",
    };
  });
