import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { expiresInLabel, inviteUrl, isInviteToken } from "@/lib/admin-invitations";
import {
  DEFAULT_ADMIN_INVITE_BODY,
  DEFAULT_ADMIN_INVITE_SUBJECT,
  adminInviteHtml,
  adminInviteText,
  renderTemplate,
  type TemplateValues,
} from "@/lib/communications";

/**
 * Delivery for administrator invitations (`0032`). The desk creates the row through
 * `admin_create_invitation`, then asks this function to mail *that row*: the recipient, token
 * and expiry are read back through `admin_invitation_email`, so no request body can redirect
 * the platform's Resend key at an arbitrary address.
 *
 * Keys live in the environment, never in the client:
 *   RESEND_API_KEY / RESEND_FROM
 *
 * Without a key the invitation still exists: this returns `configured: false` and the exact
 * setup link, which the desk offers as a copy button for WhatsApp or Slack.
 */

export type AdminInviteDelivery = {
  ok: boolean;
  configured: boolean;
  message: string;
  /** The one-time setup link, returned in every case so it can be copied by hand. */
  url: string;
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

function failed(configured: boolean, message: string, url = ""): AdminInviteDelivery {
  return { ok: false, configured, message, url };
}

type InviteEmailRow = {
  ok?: boolean;
  email?: string;
  token?: string;
  expires_at?: string;
  inviter_name?: string;
};

export const sendAdminInviteEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => {
    if (!data?.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id)) {
      throw new Error("Invalid invitation");
    }
    return { id: data.id };
  })
  .handler(async ({ data, context }): Promise<AdminInviteDelivery> => {
    const { supabase } = context;

    const { data: raw, error } = await supabase.rpc("admin_invitation_email", { _id: data.id });
    if (error) return failed(true, error.message);

    const row = (raw ?? {}) as InviteEmailRow;
    const token = row.token ?? "";
    const email = row.email ?? "";
    if (row.ok !== true || !isInviteToken(token) || !email) {
      return failed(true, "That invitation could not be read — create a fresh one.");
    }

    const url = inviteUrl(token, appOrigin());
    if (!process.env.RESEND_API_KEY) {
      return failed(
        false,
        "Email delivery is not configured on this deployment. Copy the setup link and send it yourself.",
        url,
      );
    }

    const values: TemplateValues = {
      inviter_name: row.inviter_name?.trim() || "The platform team",
      invite_url: url,
      expires_in: expiresInLabel(row.expires_at ?? ""),
    };
    const subject = renderTemplate(DEFAULT_ADMIN_INVITE_SUBJECT, values);
    const html = adminInviteHtml(DEFAULT_ADMIN_INVITE_BODY, values);
    const text = adminInviteText(DEFAULT_ADMIN_INVITE_BODY, values);
    const from = process.env.RESEND_FROM ?? "9Ja Wedding Planner <hello@9jaweddingplanner.com>";

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [email], subject, html, text }),
      });
      const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!response.ok) {
        return failed(
          true,
          body.message ?? `The email provider refused the message (${response.status}). Copy the link instead.`,
          url,
        );
      }
      return { ok: true, configured: true, message: `Invitation emailed to ${email}.`, url };
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      return failed(true, `Could not reach the email provider: ${message}. Copy the link instead.`, url);
    }
  });
