# Platform operations: reminders, data rights, limits and delivery

Migration `0036_platform_ops.sql`. This note covers the nine follow-ups it answers: due
reminders, account data rights, rate limits, free-tier caps, error reporting, installable
push, Paystack reconciliation, email deep links, storage quotas and link checking.

## 1. Due reminders (payment and appointment)

`send_due_reminders()` is a definer function that runs on a timer, never from a browser. It
writes both an in-app `notifications` row and a queued `email_outbox` row for:

| Event | When | Dedupe key |
| :--- | :--- | :--- |
| Milestone due soon | `due_date` today … +3 days | `pay-soon:<payment_id>:<due_date>:<user>` |
| Milestone late | `due_date` in the last 30 days | `pay-late:<payment_id>:<due_date>:<user>` |
| Appointment reminder | `starts_at` in the next 24 hours | `appt-soon:<appointment_id>:<starts_at>:<user>` |

Paid, cancelled and declined rows are skipped. Everyone on the booking is reached through
`booking_recipients()`, the caller-free twin of `booking_participant_contacts()`.

Scheduling: `0036` asks `pg_cron` for `17 * * * *` when the extension exists. Without it, call
the endpoint instead — every 5 to 15 minutes:

```
curl -X POST https://<host>/api/public/cron -H "x-cron-secret: $CRON_SECRET"
```

The endpoint does three jobs and reports each count:

1. `select send_due_reminders()`;
2. deliver queued emails that carry **no sender** (so it never picks up a live lifecycle
   send) through Resend, and mark each `sent` or `failed` with the gateway message;
3. push unread notifications from the last 30 minutes to each subscribed device and record
   `push_deliveries`, so a rerun cannot repeat a notification.

Without `RESEND_API_KEY` the emails stay `queued` and the response says
`configured.email: false`. Without the VAPID keys the push step is skipped.

## 2. Account data rights (Nigeria Data Protection Act)

- `export_my_data()` returns one JSON object for the caller: account row without secrets,
  profile, roles, plans (owned or planned), bookings, vendor profile, entitlements, card
  intents, last 200 notifications, last 500 messages sent and the alerts emailed to them.
- `delete_my_account()` deletes the plans and vendor rows the account owns, then the auth
  user (which cascades the rest). It refuses for the **last** administrator, and returns a
  clear support message if a foreign key from another account blocks the delete.

Both appear under **Settings → Data & alerts**: "Download my data" saves
`9ja-account-<name>-<date>.json`, and deleting needs the word `DELETE` typed first.

## 3. Rate limits

`rate_limit_hit(_bucket, _subject, _max, _window_seconds)` counts per subject in
`rate_limit_events`; `_subject = null` means the caller's own `auth.uid()`, so an account can
only spend its own budget.

| Bucket | Limit | Where it is applied |
| :--- | :--- | :--- |
| `lifecycle-email` | 20 per 10 minutes | `sendLifecycleEmail` |
| `ai-chat` | 20 per 10 minutes | `/api/ai/chat` (the daily cap stays in the database) |
| `admin-invite-preview` | 30 per hour **per token** | `admin_invitation_preview_limited()` |

The rules and their messages live in `src/lib/rate-limit.ts` and are tested.

## 4. Free-tier caps

- **Inquiry cap:** a free vendor holds 3 unanswered requests
  (`PENDING_VENDOR_CONFIRMATION`). Answering one frees a slot; Vendor Pro removes the cap.
  Trigger: `bookings_inquiry_cap`.
- **Portfolio total:** a free portfolio holds 15 images across all posts; Pro keeps its 20
  per post with no total cap. Trigger: `portfolio_total_limit`. The per-post 10/20 limit from
  `0026` is unchanged.

Copy in `src/lib/entitlements.ts` lists both. `FREE_INQUIRY_LIMIT` and
`FREE_PORTFOLIO_IMAGES` are the UI mirrors.

## 5. Error reporting and the delivery desk

- `error_reports` is written by the app boundary, the root error component and unhandled
  rejections (`src/lib/error-report.ts`). It holds the message, stack, route and labels — no
  request bodies and no tokens.
- `/admin/emails` shows the outbox (filters and counts per status, the error text on a failed
  row) and the last 50 error reports.

## 6. Installable app and phone alerts

- `public/manifest.webmanifest` + `public/icon.svg` make the app installable; `__root.tsx`
  links the manifest and sets the theme colour.
- `public/sw.js` shows a push and opens the linked page on tap. It caches nothing.
- `push_subscriptions` stores one row per device; the browser subscribes with the public
  VAPID key. The switch lives on **Settings → Data & alerts**.
- `src/lib/web-push.ts` signs the VAPID JWT and encrypts the payload (`aes128gcm`, RFC 8291)
  with Web Crypto, so no extra package is needed. A test decrypts the payload back.

Needed keys: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (server) and
`VITE_VAPID_PUBLIC_KEY` (the same public key, browser). Generate a pair with
`npx web-push generate-vapid-keys`.

## 7. Paystack reconciliation

`/admin/entitlements` now lists card checkouts and matches them to tiers by reference. A
`paid` intent with no entitlement row is flagged: money in, nothing granted. The admin copies
the reference into the payment form and records it, or refunds. Rules and tests live in
`src/lib/reconcile.ts`.

## 8. Deep links and reply-to

- `lifecycleLink()` builds the exact page: `/plans/<plan>/bookings?booking=<id>`,
  `/plans/<plan>/calendar?appointment=<id>`, `/vendor?tab=bookings&booking=<id>` or
  `/vendor?tab=calendar&appointment=<id>`. An unknown query parameter is ignored, so an old
  link still opens a working page.
- `appointmentId` travels with the appointment alert so its link lands on that appointment.
- Every email carries `reply_to` (`RESEND_REPLY_TO`, default
  `9jaweddingplanner@gmail.com`) and the body says a reply reaches support. A reply never
  reaches the other party on the booking.

## 9. Storage quotas

One guard on `storage.objects` caps each upload at 8 MB and each folder at 40 files for
`message-images` and 60 for `portfolio`. If the deployment does not allow a trigger on the
storage schema the migration raises a notice and the client checks still warn first. The
client mirrors live in `src/lib/storage-limits.ts`.

## 10. Vendor link checks

`checkVendorLinks` (server function) fetches each saved link — HEAD, then GET if the host
refuses — with a 6 second timeout, and `record_vendor_link_checks()` stores the result per
link. A reply of 200–399, 401, 403 or 429 counts as reachable; a private profile still exists.
The vendor profile shows "Check links now" and lists the failing links. It never blocks a
profile; the desk and the vendor can see the warning and act.

## Keys

| Variable | Needed by | Without it |
| :--- | :--- | :--- |
| `CRON_SECRET` | `/api/public/cron` | the endpoint answers `configured: false` |
| `SUPABASE_SERVICE_ROLE_KEY` | cron, Paystack webhook | as above |
| `RESEND_API_KEY` | lifecycle and reminder email | rows record `skipped` / stay queued |
| `RESEND_REPLY_TO` | reply address | defaults to the support address |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | push dispatch | push step skipped |
| `VITE_VAPID_PUBLIC_KEY` | the browser switch | the switch says push is not configured |

## Checks run

- `npx tsc --noEmit` — clean.
- `npx vitest run` — every suite passes, including the new reminder, rate-limit, quota,
  data-rights, reconciliation, link-check and Web Push (round-trip decryption) tests.
- The migration was applied to an in-process Postgres (PGlite) with Supabase stubs to prove
  the SQL parses and every function and table is created.
- Not checked: a real email, a real push (needs VAPID keys and a phone) and a real Payment
  reconciliation, because the deployment keys are not set here.
