# Vendor outreach: RFP email, Nigerian SMS and the daily caps

The external-vendor mailbox lets a couple or planner send a request to a business that is not
registered on 9Ja Wedding Planner. Until now the only delivery was the planner's own WhatsApp
or SMS app. This layer adds server-side delivery, an admin-editable script and per-client
limits, without the platform ever holding money.

## What is sent

One deal link, three channels, the same words:

| Channel | How | Needs |
| :--- | :--- | :--- |
| Email | Resend (`api.resend.com/emails`), branded HTML + plain text, `reply_to` the sender | `RESEND_API_KEY`, `RESEND_FROM` |
| SMS | Termii DND route (`api.ng.termii.com/api/sms/send`) | `TERMII_API_KEY`, `TERMII_SENDER_ID` |
| WhatsApp | Termii WhatsApp device (best effort) | the two above plus `TERMII_WHATSAPP_DEVICE_ID` |

Every message carries `/invites/<rfp_token>`, the claim page that shows the brief, budget and
dates. Claiming creates a `pending` vendor and a tracked conversation; accepting becomes a
booking only through the existing conversion flow.

If a key is missing the server functions return `configured: false` and change nothing. The
mailbox keeps the one-tap **WhatsApp** and **Send by SMS** buttons, which open the planner's own
app with the same pitch, so a missing gateway never loses a lead. Email delivery was previously
not connected at all; that sentence is gone from the drawer.

## Templates

Stored in `platform_settings` (migration `0029`), edited at `/admin/communications`:

- `template:vendor_rfp_email` — JSON `{ subject, body }`, plain text with placeholders
- `template:vendor_rfp_sms` — a single plain-text string

Placeholders: `{{vendor_name}}`, `{{couple_names}}`, `{{wedding_date}}`, `{{category}}`,
`{{budget}}`, `{{location}}`, `{{deal_url}}`. `src/lib/communications.ts` renders them; an
unknown placeholder is left visible so a typo is caught in the preview rather than sent.
`emailHtml()` escapes every value before it goes into the markup, so a vendor name cannot inject
HTML.

The desk previews both messages with sample data (`Tunde & Simi`, `Zircon Catering`, a Lagos
venue) and reports the SMS length and segment count, because Termii bills per 160-character
segment.

## Caps and the outreach ledger

`client_outreach_logs` records one row per attempt: client, plan, invite, channel, recipient,
provider, status (`sent` | `failed`), provider detail and time. Only `sent` rows count, so a
gateway outage does not spend a client's allowance.

- `outreach_quota(_channel)` returns `used / cap / remaining` since `lagos_day_start()`
- `log_outreach(...)` writes the row and refuses a new `sent` row once the cap is reached
- `outreach_daily_cap(_channel)` reads `max_external_emails_per_day` (default 5) and
  `max_external_sms_per_day` (default 10), clamped to 0–100 in the desk

The table has SELECT policies only — owner and `system_admin`. There is no INSERT/UPDATE/DELETE
policy: rows are written by the definer function with `auth.uid()` as the client, so a browser
cannot forge usage or delete history, and an admin cannot record outreach as somebody else.

## Admin team management

Migration `0029` also adds `user_roles.granted_at` and three definer functions:

| Function | What it does |
| :--- | :--- |
| `admin_list_admins()` | admin id, email, profile name, date the role was recorded and whether it predates tracking |
| `admin_grant_admin_role(_email)` | finds the existing account by email, inserts `system_admin` marked as tracked (an existing admin keeps their original row), returns the id |
| `admin_revoke_admin_role(_user_id)` | deletes the role; refuses self-revocation and refuses an account that is not an admin |

`/admin/admins` lists the team, promotes an email and revokes with a confirmation. The role is
never written from the browser: `user_roles` still has only its owner-read policy, and adding an
administrator no longer means running a SQL migration. Migration `0030` marks the grants that
predate role tracking (`granted_before_tracking`, backfilled for every admin row that existed at
the time), so the desk shows a **Before tracking** pill and “exact date not recorded” rather than
presenting the `0029` migration date as a grant date.

## Files

- `drizzle/migrations/0029_admin_outreach.sql` — roles, ledger, caps, templates
- `src/lib/communications.ts` — placeholders, template readers, HTML wrapper, SMS segments
- `src/lib/outreach.functions.ts` — `sendVendorRfpEmail`, `dispatchVendorAlert` (server only)
- `src/components/external-vendor-mailbox.tsx` — email button, automatic gateway attempt,
  per-channel results, manual fallback
- `src/routes/_authenticated/admin.admins.tsx` — admin team desk
- `src/routes/_authenticated/admin.communications.tsx` — templates, caps, recent messages

## Environment

| Variable | Used for |
| :--- | :--- |
| `RESEND_API_KEY` | vendor email |
| `RESEND_FROM` | from address, default `9Ja Wedding Planner <requests@9jaweddingplanner.com>` |
| `TERMII_API_KEY` | SMS / WhatsApp gateway |
| `TERMII_SENDER_ID` | registered Termii sender id (e.g. `9jaWeddings`) |
| `TERMII_WHATSAPP_DEVICE_ID` | optional Termii WhatsApp device |
| `APP_ORIGIN` | origin used to build the deal link; falls back to the request origin |

None of these are committed. In Lovable Cloud they belong in the project's secrets; a deployment
without them runs with the manual WhatsApp/SMS fallback.

## Security notes

- Both server functions require Supabase auth and load the invite by its token through the
  caller's own RLS, so a client cannot email or text a vendor from somebody else's RFP.
- The recipient is always the address/number saved on the invite, never a value from the request
  body. The server functions accept only `{ token }` (plus channels) — no free-form recipient.
- `reply_to` is the signed-in user's email, so a vendor reply reaches the couple, not support.
- The daily caps are the abuse boundary: email defaults to 5 and SMS to 10 per client per Lagos
  day, adjustable down or up (maximum 100) at `/admin/communications`.
