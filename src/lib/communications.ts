/**
 * The words a vendor receives. Templates live in `platform_settings`
 * (`template:vendor_rfp_email`, `template:vendor_rfp_sms`) with `{{placeholders}}`, so an
 * administrator can change the pitch without a deploy. Rendering and HTML wrapping are pure
 * so the desk can preview exactly what the server will send.
 */

export type TemplateValues = Record<string, string>;

export const RFP_PLACEHOLDERS = [
  "vendor_name",
  "couple_names",
  "wedding_date",
  "category",
  "budget",
  "location",
  "deal_url",
] as const;

export type RfpPlaceholder = (typeof RFP_PLACEHOLDERS)[number];

export const DEFAULT_EMAIL_SUBJECT = "{{couple_names}} would like to book {{category}}";

export const DEFAULT_EMAIL_BODY = `Hello {{vendor_name}},

{{couple_names}} are planning their wedding{{wedding_date}} and have {{budget}} set aside for {{category}}.

Location: {{location}}

Open the official brief and accept the job here:
{{deal_url}}

Accepting claims the job, creates your free vendor profile on 9Ja Wedding Planner and opens a tracked conversation with the couple. If you cannot take it, decline from the same page and we will keep looking.

Sent through 9Ja Wedding Planner — money moves directly between you and the couple; the platform never holds funds.`;

export const DEFAULT_SMS_TEMPLATE =
  "{{couple_names}} via 9Ja Wedding Planner: {{budget}} {{category}} request{{wedding_date}} in {{location}}. Brief and accept: {{deal_url}}";

export const SETTING_EMAIL_TEMPLATE = "template:vendor_rfp_email";
export const SETTING_SMS_TEMPLATE = "template:vendor_rfp_sms";
export const SETTING_EMAIL_CAP = "max_external_emails_per_day";
export const SETTING_SMS_CAP = "max_external_sms_per_day";

export const DEFAULT_EMAIL_CAP = 5;
export const DEFAULT_SMS_CAP = 10;

/** `{{key}}` substitution; unknown keys are left untouched so a typo is visible, not silent. */
export function renderTemplate(template: string, values: TemplateValues): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match,
  );
}

/** One subject + body, whether the setting holds an object, a bare string, or nothing. */
export function readEmailTemplate(value: unknown): { subject: string; body: string } {
  if (typeof value === "string" && value.trim()) return { subject: DEFAULT_EMAIL_SUBJECT, body: value };
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    const subject = typeof row.subject === "string" && row.subject.trim() ? row.subject : DEFAULT_EMAIL_SUBJECT;
    const body = typeof row.body === "string" && row.body.trim() ? row.body : DEFAULT_EMAIL_BODY;
    return { subject, body };
  }
  return { subject: DEFAULT_EMAIL_SUBJECT, body: DEFAULT_EMAIL_BODY };
}

export function readSmsTemplate(value: unknown): string {
  return typeof value === "string" && value.trim() ? value : DEFAULT_SMS_TEMPLATE;
}

/** Caps are stored as JSON numbers; a broken value falls back to the documented default. */
export function readCap(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.floor(n), 100);
}

/** Wraps the plain-text body in the platform's email chrome. Text is escaped, never trusted. */
export function emailHtml(body: string, values: TemplateValues): string {
  const paragraphs = renderTemplate(body, values)
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 14px;line-height:1.55">${escapeHtml(block).replace(/\n/g, "<br />")}</p>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f6f3ec;font-family:Georgia,'Times New Roman',serif;color:#14261f">
<div style="max-width:560px;margin:0 auto;padding:28px 22px">
  <p style="font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#a8862c;margin:0 0 6px">9Ja Wedding Planner</p>
  <h1 style="font-size:22px;margin:0 0 18px;color:#0f5132">A wedding vendor request</h1>
  <div style="background:#ffffff;border:1px solid #e4ddcc;border-radius:14px;padding:20px;font-size:15px">${paragraphs}</div>
  <p style="margin:18px 0 0;font-size:12px;color:#6b6b63">You received this because a couple or planner sent you a request through 9Ja Wedding Planner. The platform never holds or releases funds.</p>
</div></body></html>`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The sample brief the admin preview renders, marked so nobody mistakes it for a real one. */
export function previewValues(): TemplateValues {
  return {
    vendor_name: "Zircon Catering",
    couple_names: "Tunde & Simi",
    wedding_date: " on 12 December 2026",
    category: "Catering",
    budget: "₦1,500,000",
    location: "Oriental Hotel, Lekki, Lagos",
    deal_url: "https://9jaweddingplanner.com/invites/rfp_preview0000000000000000",
  };
}

/** Sample values for the invitation preview at `/admin/admins`. */
export function adminInvitePreviewValues(): TemplateValues {
  return {
    inviter_name: "Adaeze Okafor",
    invite_url: "https://9jaweddingplanner.com/admin-invite/adm_preview0000000000000000000000000000",
    expires_in: "7 days",
  };
}

/** SMS is billed per segment; the desk warns before an admin saves something expensive. */
export function smsSegments(text: string): number {
  return Math.max(1, Math.ceil(text.length / 160));
}

/* ----------------------------------------------------------------------------------------
 * Administrator invitations (`0032`). A fixed template, not a platform setting: the wording
 * is a security message (one use, email-pinned, expiring) and should not drift per tenant.
 * -------------------------------------------------------------------------------------- */

export const ADMIN_INVITE_PLACEHOLDERS = ["inviter_name", "invite_url", "expires_in"] as const;

export const DEFAULT_ADMIN_INVITE_SUBJECT =
  "You have been invited as a Platform Administrator — 9Ja Wedding Planner";

export const DEFAULT_ADMIN_INVITE_BODY = `Hello,

{{inviter_name}} has invited you to join the platform administrator team at 9Ja Wedding Planner.

Create your password and activate your access here:
{{invite_url}}

This link can only be used once and expires in {{expires_in}}. It is tied to the email address that received it, so please do not forward it.

If you were not expecting this message, you can ignore it — no account is created until the link is opened and a password is set.

Welcome aboard,
9Ja Wedding Planner`;

/** The gold-and-emerald chrome, with an invitation heading instead of the vendor brief. */
export function adminInviteHtml(body: string, values: TemplateValues): string {
  const paragraphs = renderTemplate(body, values)
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 14px;line-height:1.55">${escapeHtml(block).replace(/\n/g, "<br />")}</p>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f6f3ec;font-family:Georgia,'Times New Roman',serif;color:#14261f">
<div style="max-width:560px;margin:0 auto;padding:28px 22px">
  <p style="font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#a8862c;margin:0 0 6px">9Ja Wedding Planner</p>
  <h1 style="font-size:22px;margin:0 0 18px;color:#0f5132">Platform administrator invitation</h1>
  <div style="background:#ffffff;border:1px solid #e4ddcc;border-radius:14px;padding:20px;font-size:15px">${paragraphs}</div>
  <p style="margin:18px 0 0;font-size:12px;color:#6b6b63">For your security this link works once, only for the invited email address, and expires automatically. The platform team will never ask for your password by email.</p>
</div></body></html>`;
}

/** The plain-text alternative, so the message is readable without HTML. */
export function adminInviteText(body: string, values: TemplateValues): string {
  return renderTemplate(body, values);
}
