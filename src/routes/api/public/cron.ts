import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { sendWebPush, vapidFromEnv, type PushKeys } from "@/lib/web-push";

/**
 * The platform's timer: one endpoint that a scheduler calls (Supabase cron, GitHub Actions,
 * Vercel cron, cron-job.org). It does three jobs that must not need a signed-in browser:
 *
 *   1. `send_due_reminders()` — payment and appointment reminders into `email_outbox` and
 *      `notifications` (migration `0036`);
 *   2. flush the queued reminder emails through Resend (`sent_by IS NULL`, so it never
 *      races a live lifecycle send);
 *   3. push an unread notification to each device subscribed for that account.
 *
 * It needs `CRON_SECRET` in the `x-cron-secret` header and the service-role key. Without the
 * keys it answers `configured: false` instead of breaking a workflow.
 */

type Outbox = Database["public"]["Tables"]["email_outbox"]["Row"];

const MAX_EMAILS_PER_RUN = 25;
const MAX_PUSH_PER_RUN = 40;

function json(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function origin(): string {
  return (process.env.APP_ORIGIN ?? "https://9jaweddingplanner.com").replace(/\/$/, "");
}

async function run(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return json({ ok: false, configured: false, message: "CRON_SECRET is not set." }, 503);
  const given = request.headers.get("x-cron-secret") ?? "";
  if (given !== secret) return json({ ok: false, message: "Wrong or missing cron secret." }, 401);

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return json({ ok: false, configured: false, message: "The service-role key is not set." }, 503);
  }
  const admin = createClient<Database>(url, serviceKey, { auth: { persistSession: false } });

  // 1. Put the due reminders in the queue.
  const { data: queued, error: sweepError } = await admin.rpc("send_due_reminders");
  if (sweepError) return json({ ok: false, message: sweepError.message }, 500);

  // 2. Deliver reminder emails. Only sweep-written rows, never a live send in flight.
  let emailed = 0;
  let emailFailed = 0;
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const from = process.env.RESEND_FROM ?? "9Ja Wedding Planner <hello@9jaweddingplanner.com>";
    const replyTo = process.env.RESEND_REPLY_TO?.trim() || "9jaweddingplanner@gmail.com";
    const { data: pending } = await admin
      .from("email_outbox")
      .select("*")
      .eq("status", "queued")
      .is("sent_by", null)
      .lt("created_at", new Date(Date.now() - 60_000).toISOString())
      .order("created_at")
      .limit(MAX_EMAILS_PER_RUN);

    for (const row of (pending ?? []) as Outbox[]) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from,
            to: [row.to_email],
            reply_to: replyTo,
            subject: row.subject,
            text: row.body,
          }),
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { message?: string };
          await admin
            .from("email_outbox")
            .update({ status: "failed", error: body.message ?? `Refused (${response.status})` })
            .eq("id", row.id);
          emailFailed += 1;
          continue;
        }
        await admin.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", row.id);
        emailed += 1;
      } catch (error) {
        await admin
          .from("email_outbox")
          .update({ status: "failed", error: String((error as Error)?.message ?? error).slice(0, 300) })
          .eq("id", row.id);
        emailFailed += 1;
      }
    }
  }

  // 3. Push the notifications that nobody has opened yet.
  let pushed = 0;
  let pushDropped = 0;
  const vapid = vapidFromEnv();
  if (vapid) {
    const since = new Date(Date.now() - 30 * 60_000).toISOString();
    const { data: notes } = await admin
      .from("notifications")
      .select("id, user_id, title, body, link, created_at")
      .gte("created_at", since)
      .is("read_at", null)
      .order("created_at")
      .limit(MAX_PUSH_PER_RUN);

    for (const note of notes ?? []) {
      const { data: subs } = await admin
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", note.user_id)
        .limit(5);
      if (!subs?.length) continue;

      const { data: already } = await admin
        .from("push_deliveries")
        .select("endpoint")
        .eq("notification_id", note.id);
      const done = new Set((already ?? []).map((row) => row.endpoint));

      for (const sub of subs) {
        if (done.has(sub.endpoint)) continue;
        try {
          const result = await sendWebPush(sub as PushKeys, {
            title: note.title,
            body: note.body ?? "",
            url: `${origin()}${note.link ?? "/plans"}`,
            tag: note.id,
          }, vapid);
          if (result.ok) {
            await admin.from("push_deliveries").insert({ notification_id: note.id, endpoint: sub.endpoint });
            pushed += 1;
            continue;
          }
          if (result.status === 404 || result.status === 410) {
            await admin.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
            pushDropped += 1;
          }
        } catch {
          // A push service that is down should not fail the whole run.
        }
      }
    }
  }

  return json({
    ok: true,
    configured: { email: !!resendKey, push: !!vapid },
    reminders: queued ?? 0,
    emailed,
    emailFailed,
    pushed,
    pushDropped,
  });
}

export const Route = createFileRoute("/api/public/cron")({
  server: {
    handlers: {
      GET: async ({ request }) => run(request),
      POST: async ({ request }) => run(request),
    },
  },
});
