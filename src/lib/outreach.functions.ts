import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { money, niceDate } from "@/lib/ng";
import { normaliseNgPhone } from "@/lib/invite-links";
import {
  SETTING_EMAIL_TEMPLATE,
  SETTING_SMS_TEMPLATE,
  emailHtml,
  readEmailTemplate,
  readSmsTemplate,
  renderTemplate,
  type TemplateValues,
} from "@/lib/communications";

/**
 * Gateway delivery for the external-vendor mailbox. Nothing here is automatic money or a
 * marketing blast: a signed-in couple or planner can send one RFP, which they just composed,
 * to the external vendor they chose. Every attempt is checked against the per-client daily
 * cap in `client_outreach_logs` and recorded through `log_outreach()`.
 *
 * Keys live in the environment, never in the client:
 *   RESEND_API_KEY / RESEND_FROM          vendor email
 *   TERMII_API_KEY / TERMII_SENDER_ID     Nigerian SMS (DND route)
 *   TERMII_WHATSAPP_DEVICE_ID            optional Termii WhatsApp device
 *
 * A missing key is not an error: it returns `configured: false` and the desk falls back to
 * the one-tap WhatsApp and SMS links, so no lead is lost while a gateway is unfunded.
 */

export type Channel = "email" | "sms" | "whatsapp";

export type DeliveryResult = {
  channel: Channel;
  ok: boolean;
  configured: boolean;
  message: string;
  remaining: number | null;
};

type InviteRow = {
  id: string;
  invite_token: string | null;
  plan_id: string;
  vendor_name: string;
  vendor_email: string;
  vendor_phone: string | null;
  category: string;
  state: string | null;
  city: string | null;
  wedding_date: string | null;
  budget_allocated: number | null;
  notified_channels: string[];
};

type PlanRow = {
  couple_names: string;
  wedding_date: string | null;
  venue: string | null;
  city: string | null;
  state: string | null;
  currency: string | null;
};

function appOrigin(): string {
  const configured = process.env.APP_ORIGIN;
  if (configured) return configured.replace(/\/$/, "");
  try {
    return new URL(getRequest().url).origin;
  } catch {
    return "https://9jaweddingplanner.com";
  }
}

function inviteValues(invite: InviteRow, plan: PlanRow | null): TemplateValues {
  const weddingDate = invite.wedding_date ?? plan?.wedding_date ?? null;
  const location = [plan?.venue, invite.city || plan?.city, invite.state || plan?.state]
    .filter(Boolean)
    .join(", ");
  return {
    vendor_name: invite.vendor_name,
    couple_names: plan?.couple_names ?? "A couple",
    wedding_date: weddingDate ? ` on ${niceDate(weddingDate)}` : "",
    category: invite.category,
    budget:
      invite.budget_allocated && invite.budget_allocated > 0
        ? money(Number(invite.budget_allocated), plan?.currency ?? "NGN")
        : "a budget to agree",
    location: location || "location to confirm",
    deal_url: `${appOrigin()}/invites/${invite.invite_token ?? ""}`,
  };
}

async function loadInvite(
  supabase: SupabaseClient<Database>,
  token: string,
): Promise<{ invite: InviteRow; plan: PlanRow | null }> {
  const { data: invite, error } = await supabase
    .from("external_vendor_invites")
    .select(
      "id, invite_token, plan_id, vendor_name, vendor_email, vendor_phone, category, state, city, wedding_date, budget_allocated, notified_channels",
    )
    .eq("invite_token", token)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!invite) throw new Error("That RFP no longer exists, or you do not have access to it.");

  const { data: plan } = await supabase
    .from("wedding_plans")
    .select("couple_names, wedding_date, venue, city, state, currency")
    .eq("id", invite.plan_id)
    .maybeSingle();

  return { invite: invite as InviteRow, plan: (plan as PlanRow | null) ?? null };
}

async function quota(
  supabase: SupabaseClient<Database>,
  channel: Channel,
): Promise<{ used: number; cap: number; remaining: number }> {
  const { data, error } = await supabase.rpc("outreach_quota", { _channel: channel });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  return {
    used: Number(row?.used ?? 0),
    cap: Number(row?.cap ?? 0),
    remaining: Number(row?.remaining ?? 0),
  };
}

async function record(
  supabase: SupabaseClient<Database>,
  channel: Channel,
  invite: InviteRow,
  recipient: string,
  provider: string,
  status: "sent" | "failed",
  detail: string | null,
): Promise<number | null> {
  const { data, error } = await supabase.rpc("log_outreach", {
    _channel: channel,
    _recipient: recipient,
    _plan: invite.plan_id,
    _invite: invite.id,
    _provider: provider,
    _status: status,
    ...(detail === null ? {} : { _detail: detail }),
  });
  if (error) return null;
  return typeof data === "number" ? data : null;
}

async function markChannel(supabase: SupabaseClient<Database>, invite: InviteRow, channel: Channel) {
  const next = Array.from(new Set([...(invite.notified_channels ?? []), channel]));
  await supabase
    .from("external_vendor_invites")
    .update({ notified_channels: next, last_notified_at: new Date().toISOString() })
    .eq("id", invite.id);
}

function failed(channel: Channel, configured: boolean, message: string): DeliveryResult {
  return { channel, ok: false, configured, message, remaining: null };
}

export const sendVendorRfpEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { token: string }) => {
    if (!data?.token || data.token.length < 10 || data.token.length > 100) throw new Error("Invalid RFP token");
    return data;
  })
  .handler(async ({ data, context }): Promise<DeliveryResult> => {
    const { supabase, claims } = context;
    const { invite, plan } = await loadInvite(supabase, data.token);

    if (!invite.vendor_email) return failed("email", true, "This vendor has no email address on the inquiry.");
    if (!process.env.RESEND_API_KEY) {
      return failed("email", false, "Email delivery is not configured on this deployment. Use the WhatsApp or SMS link instead.");
    }

    const space = await quota(supabase, "email");
    if (space.remaining <= 0) {
      return failed("email", true, `Daily email limit reached (${space.cap}). Resets at Lagos midnight — use WhatsApp or SMS.`);
    }

    const { data: rows } = await supabase
      .from("platform_settings")
      .select("key, value")
      .in("key", [SETTING_EMAIL_TEMPLATE]);
    const templateRow = (rows ?? []).find((r: { key: string }) => r.key === SETTING_EMAIL_TEMPLATE);
    const template = readEmailTemplate(templateRow?.value);
    const values = inviteValues(invite, plan);
    const subject = renderTemplate(template.subject, values);
    const html = emailHtml(template.body, values);
    const text = renderTemplate(template.body, values);
    const from = process.env.RESEND_FROM ?? "9Ja Wedding Planner <requests@9jaweddingplanner.com>";
    const replyTo = typeof claims?.email === "string" ? claims.email : undefined;

    let providerMessage = "";
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [invite.vendor_email], reply_to: replyTo, subject, html, text }),
      });
      const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!response.ok) {
        providerMessage = body.message ?? `Resend refused the message (${response.status}).`;
        await record(supabase, "email", invite, invite.vendor_email, "resend", "failed", providerMessage);
        return failed("email", true, providerMessage);
      }
      providerMessage = body.id ?? "sent";
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      await record(supabase, "email", invite, invite.vendor_email, "resend", "failed", message);
      return failed("email", true, `Could not reach the email provider: ${message}`);
    }

    const remaining = await record(supabase, "email", invite, invite.vendor_email, "resend", "sent", providerMessage);
    await markChannel(supabase, invite, "email");
    return { channel: "email", ok: true, configured: true, message: `Emailed ${invite.vendor_name}.`, remaining };
  });

export const dispatchVendorAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { token: string; channels?: Channel[] }) => {
    if (!data?.token || data.token.length < 10 || data.token.length > 100) throw new Error("Invalid RFP token");
    return data;
  })
  .handler(async ({ data, context }): Promise<DeliveryResult[]> => {
    const { supabase } = context;
    const { invite, plan } = await loadInvite(supabase, data.token);
    const values = inviteValues(invite, plan);

    const { data: rows } = await supabase
      .from("platform_settings")
      .select("key, value")
      .in("key", [SETTING_SMS_TEMPLATE]);
    const smsRow = (rows ?? []).find((r: { key: string }) => r.key === SETTING_SMS_TEMPLATE);
    const smsText = renderTemplate(readSmsTemplate(smsRow?.value), values);

    const phone = normaliseNgPhone(invite.vendor_phone);
    const requested = (data.channels ?? ["sms", "whatsapp"]).filter(
      (c): c is "sms" | "whatsapp" => c === "sms" || c === "whatsapp",
    );
    const results: DeliveryResult[] = [];

    for (const channel of requested) {
      const deviceId = process.env.TERMII_WHATSAPP_DEVICE_ID;
      if (channel === "whatsapp" && !deviceId) {
        results.push(failed("whatsapp", false, "WhatsApp gateway not configured — use the one-tap WhatsApp button."));
        continue;
      }
      if (!process.env.TERMII_API_KEY || !process.env.TERMII_SENDER_ID) {
        results.push(failed(channel, false, "SMS gateway not configured — use the one-tap SMS button."));
        continue;
      }
      if (!phone) {
        results.push(failed(channel, true, "This vendor has no phone number on the inquiry."));
        continue;
      }

      const space = await quota(supabase, channel);
      if (space.remaining <= 0) {
        results.push(
          failed(channel, true, `Daily ${channel === "sms" ? "SMS" : "WhatsApp"} limit reached (${space.cap}). Resets at Lagos midnight.`),
        );
        continue;
      }

      const endpoint =
        channel === "whatsapp" ? "https://api.ng.termii.com/api/whatsapp/send" : "https://api.ng.termii.com/api/sms/send";
      const payload: Record<string, string> = {
        api_key: process.env.TERMII_API_KEY,
        to: phone,
        from: channel === "whatsapp" ? (deviceId as string) : process.env.TERMII_SENDER_ID,
        sms: smsText,
        type: "plain",
      };
      if (channel === "sms") payload.channel = "dnd";

      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string; message_id?: string };
        if (!response.ok || (body.code && body.code !== "ok")) {
          const message = body.message ?? `Gateway refused the message (${response.status}).`;
          await record(supabase, channel, invite, phone, "termii", "failed", message);
          results.push(failed(channel, true, message));
          continue;
        }
        const remaining = await record(supabase, channel, invite, phone, "termii", "sent", body.message_id ?? "sent");
        await markChannel(supabase, invite, channel);
        results.push({ channel, ok: true, configured: true, message: `Sent to ${phone}.`, remaining });
      } catch (error) {
        const message = String((error as Error)?.message ?? error);
        await record(supabase, channel, invite, phone, "termii", "failed", message);
        results.push(failed(channel, true, `Could not reach the gateway: ${message}`));
      }
    }

    return results;
  });
