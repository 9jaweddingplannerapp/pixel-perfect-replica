# Implementation summary — 1 December 2026

One day of work on the post-Supabase-switch build. Everything below is merged on
`main`, applied to the live project (`cgrobpzgtoztiwgjcacy`) and verified against it.
The per-feature records live in the linked docs; this page is the index and the
"What changed today, and what is still missing" view.

## At a glance

| Area | What shipped | Doc |
| :--- | :--- | :--- |
| Vendor & planner onboarding | `/register/planner`, CAC/packages, three-way booking attribution | [vendor-planner-onboarding.md](vendor-planner-onboarding.md) |
| Payout privacy & availability | `vendor_payout_accounts`, `vendor_unavailability`, public busy-dates view | [vendor-planner-onboarding.md](vendor-planner-onboarding.md) |
| Admin portal | `/admin/*` control room with 7 desks, analytics RPC, broadcast | [admin-portal.md](admin-portal.md) |
| Vendor search | Shared filter bar, keyword/price/location/date, smart plan context | [vendor-search.md](vendor-search.md) |
| Cards & input behaviour | Stars + Verified badge on cards, debounced keyword box | [vendor-search.md](vendor-search.md) |
| Deal-token bridge | Claimable RFP links, public landing page, accept-to-booking with budget sync | [vendor-deal-tokens.md](vendor-deal-tokens.md) |
| Sign-up & workspaces | Shared 3-way role selector, in-app activation, workspace switcher, default landing | [workspace-switching.md](workspace-switching.md) |
| Payment schedule | Deposit/milestone/balance per booking, derived totals, package & dossier output | [payment-schedule.md](payment-schedule.md) |
| Day-of call sheet | Printable per-vendor timeline with arrivals, contacts, service notes and running order | [call-sheet.md](call-sheet.md) |
| Vendor-tagged timeline | `plan_timeline.vendor_id`/`booking_id` + guard, per-vendor running order on the call sheet | [call-sheet.md](call-sheet.md) |
| Vendor trust & contact | Eloity in 40-second approval, anon lockout on vendor phone, no WhatsApp blocks | [vendor-trust-and-contact.md](vendor-trust-and-contact.md) |
| Milestone template | 50% procurement / 30% progress / 20% completion seeder with due dates | [payment-schedule.md](payment-schedule.md) |
| Booking-scoped vendor phone | `vendor_contacts` with owner/admin/booking-participant RLS; call sheet, package, admin desks read through it | [vendor-trust-and-contact.md](vendor-trust-and-contact.md) |
| Editable pages & legal | 6 seeded legal pages, landing sections, nav links and platform settings with an admin editor | [content-and-legal.md](content-and-legal.md) |

Ten migrations (`0013`–`0022`) and 27 new files under `src/` (7 components, 7 libs,
4 unit tests, 9 routes), plus 10 migration snapshots and 10 docs (9 feature records and this
summary) — 57 new files in all. The six feature commits (`3618498..96f56f0`) touched 54
files: +4,560 / −210 lines; the RFP conversion (`0018`), workspace switching (`0019`), the
payment schedule (`0020`–`0021`) and the call sheet ship on top of them.

## Commit timeline

| Commit | Subject |
| :--- | :--- |
| `a1e677b` | Give Event Planners their own signup and sync bookings three ways. |
| `7ce38b8` | Move payouts behind booking-scoped RLS and give admins a real control room. |
| `30d7fb7` | Give couples a real vendor search: keywords, tiers and plan location. |
| `34161a0` | Turn external vendor requests into claimable RFP links. |
| `3e9f472` | Merge Lovable's dependency bump and regenerated Supabase types. |
| `96f56f0` | Keep the RFP pitch readable when the couple sends the request. |

## 1. Onboarding: three join paths

`/register` now splits into `/register/couple`, `/register/vendor` and
`/register/planner`. The planner route sends `account_type: "planner"`, and
`handle_new_user()` guarantees the `vendor` role plus the `Event Planner` category,
which unlocks the *Client Wedding Plans* tab and `/plans/new?client=true` without an
admin step. Credentials (`cac_number`, `years_experience`, `planning_packages`) live on
`vendors`; the package vocabulary is `PLANNER_PACKAGES` in `src/lib/planner.ts`.

Booking attribution became three-way: `bookings.planner_id` / `planner_name` are filled
by the `bookings_plan_attribution` trigger and frozen in `bookings_guard`, and
`notify_booking_party()` notifies the couple account, the linked couple, the lead planner
and the vendor. `bookings.client_id` still records whichever account pressed
**Request booking** — it is an audit trail, not the couple identity.

## 2. Payout privacy and blackout dates (`0014`)

Payout details moved off the publicly-readable `vendors` table into
**`vendor_payout_accounts`** (NUBAN-checked account number). Anonymous has no privilege;
the owner reads and writes; a couple or planner sees the account only once a booking
exists; admins read. `src/lib/package.ts` fetches them under RLS and prints a **Where to
pay** table for contracted vendors only. The platform never holds funds.

**`vendor_unavailability`** (owner-only, private `reason`) backs the vendor Calendar tab.
Public search reads the narrow **`vendor_busy_dates`** view (vendor + date, no reason) and
drops vendors with a blackout on the selected date.

## 3. Admin portal (`0015`)

`/admin` is a dedicated control room behind `system_admin`, with its own `AdminShell`:
grouped drawer, global search across vendors/plans/profiles, quick actions, and
couple/vendor preview links. Seven desks: dashboard KPIs and charts, vendors (approve /
decline / reopen + payout audit), planners, weddings, bookings ledger, categories and
system (quota, edit log, broadcast, per-plan edit reset).

Reads rely on new `system_admin` SELECT policies on nine tables plus
`get_platform_analytics()`; writes stay behind `has_role` checks in
`admin_broadcast()` and `admin_reset_plan_edits()`. There is deliberately no direct
table write for plans, bookings or profiles.

## 4. Vendor search that matches the cards (`0016` + `34161a0`)

One `Filters` state now drives both `/vendors` and the in-plan vendor tab: debounced
keyword over name/description/service areas/city/price, category pills, state/city/area,
availability date, price tier, minimum rating and verified-only, with active chips, reset,
a live count and contextual empty states from `emptySearchHint()`.

Price tier is an explicit `vendors.price_tier` (`budget | moderate | luxury`) with an
`price_range` parsing fallback in `effectiveTier()`; per-plate and percentage prices are
not inferred because they are not comparable. The plan tab pre-fills the wedding's
state/city and offers **Show all Nigeria**.

The card work closes the gap between filter and result:

- `useVendorSearch` runs **one** `vendor_reviews` query per page, folds it with
  `summariseRatings()` and attaches `rating: { average, count }`; `minRating` reads the
  same numbers the card prints.
- `VendorCard` shows five stars, the average to one decimal and the count (or
  "No reviews yet"), plus the **Verified** badge from `social_verified`.
- Saved vendors on the plan tab use `useVendorRatings(ids)` — one query for the list.
- External directory listings carry no rating or verification, and the UI says so.

The keyword box keeps a local draft and commits after `KEYWORD_DEBOUNCE_MS` (350 ms), so
a typed word costs one query instead of one per keystroke.

## 5. Deal-token bridge for external vendors (`0017`)

The problem: Nigerian artisans answer WhatsApp and SMS, Google listings expose phone
numbers, so a plain "Contact vendor" button leaked the deal off-platform.

The bridge gives every request a public, unguessable token (`rfp_` + 32 hex) and a landing
page where the money is shown first:

```text
directory card → brief + budget → external_vendor_invites row + rfp_ token
   → planner sends WhatsApp / SMS / copied link
   → /invites/rfp_… (public) → "Accept request" → claim_external_invite()
   → pending vendor profile + vendor role → planner sees "Claimed"
```

`0017` adds `invite_token` (unique), `viewed_at`, `claimed_at` / `claimed_by` /
`claimed_vendor_id`, `notified_channels` and `last_notified_at`. Status keeps the existing
vocabulary — `sent → viewed → accepted` (displayed as **Claimed**) or `declined` — so old
rows and the dispatch list keep working. `external_invites_guard()` treats the token,
`viewed_at` and claim stamps as server-owned; the RPCs raise a transaction-local
`app.invite_claim` flag to write them.

Four `SECURITY DEFINER` RPCs, all revoking `PUBLIC` first:

| RPC | Caller | Returns |
| :--- | :--- | :--- |
| `get_external_invite` | anon + authenticated | proposal (budget, date, location, guests, requirements) |
| `mark_external_invite_viewed` | anon + authenticated | `{ ok, status, viewed_at }` |
| `claim_external_invite` | authenticated only | `{ ok, vendor_id, business_name, created_profile, already_claimed }` |
| `decline_external_invite` | anon + authenticated | `{ ok, status }` |

The proposal payload never carries the invite id, plan id, planner contact details or the
vendor's own contact details — those open after the claim. Claiming provisions a `pending`
vendor row and the `vendor` role (an admin still approves it), is idempotent for the same
account, refused for a different account, and refused on a declined request. It does
**not** create a booking: the booking request still comes from the plan, which keeps
`bookings.client_id` honest.

`ExternalVendorMailbox` saves the brief, generates the token, and offers **Copy**,
**WhatsApp** (pre-filled pitch) and **SMS** (short alert), recording each used channel in
`notified_channels`. The dispatch list shows status, channels, `Claimed <date> · now a
platform vendor` and an **RFP link** button to re-send without recreating the request.
`/invites/$token` handles stale, declined and already-claimed links as real states rather
than errors. `96f56f0` fixed the couple-sent pitch so it introduces the organiser instead
of inventing a planner name.

## 6. Accepting a claimed vendor: booking + budget (`0018`)

A claim reserves the job; the planner still has to accept it. The dispatch row gains
**Accept & book** once the request is claimed, and
`convert_external_invite_to_booking()` does the rest in one transaction:

| Field | Value |
| :--- | :--- |
| `bookings.client_id` | the invite's `client_id` — the account that sent the RFP, never the vendor who claimed it |
| `bookings.vendor_id` | the claimed vendor |
| `bookings.planner_id` / `planner_name` | filled by `bookings_plan_attribution`, like every other booking |
| `bookings.agreed_fee` | the agreed amount, defaulting to the budget offered in the RFP |
| `bookings.status` | `PENDING_VENDOR_CONFIRMATION`, so the vendor still confirms |

The RPC is authenticated-only and restricted to the couple, the plan's planner or an
admin — the vendor cannot accept their own claim. It is idempotent through
`invite.booking_id`, and the existing `bookings_no_dup` index reports a duplicate pending
request instead of creating a second one.

One `budget_items` row keeps the package and budget tab accurate: the vendor category is
mapped onto the expense buckets (Caterer → Catering, Photographer → Photography & Video,
…, else Other), the description is `<business> · <service>`, `estimated` and `actual` both
carry the agreed amount, `paid` stays 0, the expense date is the wedding date, and the note
names the RFP. The invite stores `booking_id`, `budget_item_id`, `agreed_amount`,
`converted_at` and `converted_by`, all server-owned in the guard. If the planner later
edits `bookings.agreed_fee`, the `sync_invite_booking_budget` trigger updates the linked
expense and `agreed_amount` so the two never drift apart.

## 7. Sign-up paths and workspace switching (`0019`)

All four registration pages now share one three-way selector (`RoleTabs` from
`src/components/register-roles.tsx`) and the same guidance note: the choice is the
account's **primary** workspace, and other roles can be activated later. `/register` uses
the larger `RoleCards` version with each role's unlocks, and the homepage presents all
three paths (couples, event planners, vendors) in both the hero and the action cards.

An existing account can add a business workspace without a second email:
`activate_vendor_workspace()` (definer, because `vendors` has no client INSERT policy)
creates the same `pending` row and `vendor` role as signup, forces the `Event Planner`
category when the planner option is chosen, and is idempotent for repeat calls.
`WorkspaceActivation` is the dialog, used from the profile menu and `/settings`.

Switching is derived from the URL (`workspaceForPath`): the header badge, the drawer's
"Viewing" banner with a one-tap switch, and the profile menu's **Workspace** section with
**Current** badges all agree with the open page. The mobile bar is contextual — in the
vendor studio its tabs are Bookings, Calendar, Payments, Services and Account, using the
new deep links `/vendor?tab=…`. `/settings` gains a **Workspaces & primary role** card that
lists roles, stores `profiles.default_workspace`, and links payout details and planner
credentials; sign-in lands there through `landingPath()`, which ignores a vendor
preference on accounts without the role.

## 8. Payment schedules (`0020`–`0021`)

`booking_payments` splits an agreed fee into `deposit`, `milestone` and `balance` rows with
`amount`, `paid`, `due_date`, `paid_at` and `sort`. RLS is the booking's participants plus
the plan owner, so the couple, the vendor and the planner all see the same schedule.

When a booking has any milestone, `sync_booking_payment_totals()` owns
`bookings.agreed_fee` (sum of amounts) and `bookings.amount_received` (sum of paid), and
`bookings_guard` rejects direct writes to them — so the existing payment summaries, the
couple's package and the vendor's dossier can never disagree with the schedule. `0021`
narrowed that bypass after a probe showed a transaction-wide flag let a later direct write
through: it is now scoped to the exact booking id and cleared immediately.

Existing bookings with a fee were backfilled as a single "Agreed fee" milestone. The
`PaymentSchedule` component is the vendor's editor (add/edit/remove milestones, record
received, seed the default 50/50 deposit and balance) and the couple's read-only view on
Active bookings. `src/lib/package.ts` gained a *Vendor payment schedule* table and a
*Milestone balance due* line in the couple's package, and a *Payment schedule* table plus
the same balance line in the vendor's client dossier. Milestone states (`Paid`,
`Part-paid`, `Overdue`, `Due`) come from `src/lib/payment-schedule.ts`.

## 9. Printable day-of call sheet

`src/lib/call-sheet.ts` turns the two existing records into one page for the wedding
morning. `buildCallSheet()` is pure and tested: it keeps only `CONFIRMED`, `IN_PROGRESS`
and `COMPLETED` bookings, takes each vendor's arrival from the earliest non-cancelled
appointment (falling back to `bookings.requested_at`, never invented), collects contacts
from the vendor profile and service notes from the booking plus appointments, and sorts
vendors by arrival with the unscheduled ones last. The plan's `plan_timeline` becomes the
shared running order, grouped by ceremony.

`downloadCallSheet()` fetches the plan (with the planner's business name and phone), the
plan's bookings, appointments and timeline, then downloads a self-contained HTML file with
print CSS: header, **Vendor arrivals** table, a detail card per vendor, and the **Running
order**. Times print in Africa/Lagos wall-clock time. The **Print call sheet** button on
Plan → Day-of timeline runs it and toasts the result.

## 10. Vendor-tagged timeline (`0022`)

Section 9 could only print one plan-wide programme because `plan_timeline` had no vendor.
Migration `0022` adds `vendor_id` and `booking_id`, plus the `plan_timeline_tag` trigger:
the vendor is always derived from the booking, a booking from another plan is refused, a
mismatched pair is refused, and a vendor can only be tagged when it is approved or already
has a booking on that plan.

The timeline page now shows a select on every item — *Whole day (no vendor)* or one of the
plan's bookings ("Gold Catering · Catering") — and writes both columns. `buildCallSheet`
assigns each tagged item once: under its booking, or under the first confirmed booking for
that vendor when only `vendor_id` is set. Each vendor card gains *Running order for
<vendor>*; the separate **Whole-day running order** holds the untagged items (church
service, MC script, family rites). `stats.tagged` counts what moved.

## 11. Eloity, private phone numbers, no WhatsApp blocks (`0022`)

`eloity.com` joins Instagram, TikTok and Facebook in `KNOWN_SOCIAL_HOSTS`, so an Eloity
store link now starts the same 40-second auto-approval (the timer itself is DB-side and was
not changed). Copy on both registration pages and the vendor profile editor names Eloity as
accepted.

Vendor phone numbers stop being public: `0022` replaces the table-wide anon grant with an
explicit column list (`PUBLIC_VENDOR_COLUMNS`), so a signed-out `select *` is refused and
the number cannot be scraped to move a conversation off-platform. Both public queries now
select the public columns explicitly, and the profile page tells visitors numbers are
shared only with confirmed bookings and points platform questions at
`9jaweddingplanner@gmail.com`. Phone labels lost their "(WhatsApp)" suffix, the contact
page's "Hotline / WhatsApp" became "Support hotline", and no working-hours field was added
(there never was one; availability is blackout dates + calendar). Full record:
[vendor-trust-and-contact.md](vendor-trust-and-contact.md).

## 12. 50 / 30 / 20 milestone template (`0022`)

`seed_booking_milestones(_booking)` creates the Nigerian split from the agreed fee:
procurement deposit 50% due today, progress payment 30% due 14 days before the wedding
(clamped to today), completion balance 20% due on the wedding day. It refuses a second
schedule, refuses a zero fee, and checks the caller is a booking participant or plan owner.
The empty-schedule button now calls it instead of inserting a 50/50 pair client-side;
`seedSchedule` mirrors the numbers and is tested. The "escrow" wording stays honest: the
platform records due dates and amounts received, and the UI says money moves between couple
and vendor directly. Product model and unpaid roadmap (couple pass, vendor Pro, real escrow,
signup blueprint): [product-model-2026-12-02.md](product-model-2026-12-02.md).

## 13. Vendor phone numbers become booking-scoped (`0023`)

`0022` hid `vendors.phone` from the anon key, but any signed-in account could still read
it with `select *`. `0023` finishes the job: the number moves to `vendor_contacts`, and the
column is dropped from `vendors`. RLS on the new table allows the owner (`is_vendor_owner`),
a `system_admin`, and a couple or planner with a booking for that vendor
(`is_booking_participant` / `owns_plan` on one of its bookings). A saved-but-unbooked vendor
returns no row, so there is no number to leak.

`handle_new_user`, `activate_vendor_workspace` and `claim_external_invite` now write the
number beside the profile instead of on the vendors row. Every reader uses `vendorPhone()`
and `VENDOR_CONTACT_SELECT` (`src/lib/vendor-contact.ts`): the call sheet (bookings and the
plan's planner), the printable couple package (contracted vendors and the saved-vendor
table), the vendor's own client dossier, the admin vendor desk, the planner desk and the CSV
export. A saved vendor in the package now prints "—" until there is a booking, which is the
intended behaviour rather than a regression.

## 14. Legal pages and landing copy are editable (`0023`)

`content_pages`, `content_sections` and `platform_settings` are seeded with six legal pages
(privacy, terms, cookies, payments & refunds, vendor terms, data protection), the four
landing sections (hero, features, join, closing CTA) and the site-wide footer values. The
landing route renders its enabled sections in order with built-in fallbacks; `/legal` lists
the published legal pages and `/legal/$slug` renders one; the footer builds its grouped legal
navigation and tagline from the same rows.

Admins edit all of it at **Platform → Pages & legal** (`/admin/content`): page metadata and
nav placement, each section's copy, new pages and sections, and the JSON platform settings.
Reads are public for published/enabled rows; writes are `system_admin` policies. Record:
[content-and-legal.md](content-and-legal.md).

## Migrations and types

| Migration | Purpose | Live |
| :--- | :--- | :--- |
| `0013_vendor_planner_onboarding.sql` | planner credentials, booking attribution + notify fan-out | applied |
| `0014_vendor_payout_privacy_blackouts.sql` | payout table + RLS, blackout table, busy-dates view | applied |
| `0015_admin_platform.sql` | 9 admin read policies, 3 admin functions | applied |
| `0016_vendor_price_tier.sql` | `vendors.price_tier` + check constraint | applied |
| `0017_external_invite_tokens.sql` | token/claim columns, guard rewrite, 4 RPCs | applied |
| `0018_invite_booking_conversion.sql` | conversion RPC, booking → budget sync, fee-follow trigger | applied |
| `0019_workspace_switching.sql` | `profiles.default_workspace`, in-app workspace activation RPC | applied |
| `0020_booking_payment_schedule.sql` | `booking_payments`, derived booking totals, backfill | applied |
| `0021_harden_payment_sync.sql` | scoped + cleared bypass for schedule-owned totals | applied |
| `0022_timeline_tags_and_trust.sql` | timeline vendor/booking tags + guard, private vendor phone, 50/30/20 seeder | applied |
| `0023_vendor_contacts_and_content.sql` | `vendor_contacts` + RLS (phone off `vendors`), content pages/sections/settings + seeds | applied |

Every migration ships a snapshot in `drizzle/migrations/meta/` and a `_journal.json`
entry; `src/integrations/supabase/types.ts` is kept in sync by hand. `3e9f472` merged
Lovable's dependency bump and regenerated types, then re-applied the `0017` columns and
function entries on top of the alphabetical reordering.

## New files

- **Routes:** `register.planner.tsx`, `invites.$token.tsx`, and the seven `admin.*` desks.
- **Components:** `admin-shell.tsx`, `admin-charts.tsx`, `vendor-blackouts.tsx`,
  `invite-booking-dialog.tsx`, `register-roles.tsx`, `workspace-activation.tsx`,
  `payment-schedule.tsx`.
- **Libs:** `planner.ts`, `vendor-search.ts`, `admin.ts`, `invite-links.ts`,
  `workspaces.ts`, `payment-schedule.ts`, `call-sheet.ts` (plus the
  `payment-schedule`, `workspaces`, `call-sheet` and `vendor-verification` unit tests).
- **Docs:** `vendor-planner-onboarding.md`, `admin-portal.md`, `vendor-search.md`,
  `vendor-deal-tokens.md`, `workspace-switching.md`, `payment-schedule.md`,
  `call-sheet.md`, `vendor-trust-and-contact.md`, `product-model-2026-12-02.md`, and this
  summary.

## Verification performed

- `npm run build` → 0; `npx tsc --noEmit` → 0 (build first, it regenerates
  `src/routeTree.gen.ts`).
- `npx drizzle-kit check` → clean with 23 migrations.
- `npx vitest run src/lib/external-invites.test.ts` → 15/15 (the four conversion-parser
  cases were added with `0018`).
- `0022` probes (rolled back): a timeline item tagged with a booking got that booking's
  vendor; a booking from another plan and a mismatched vendor were both refused;
  `seed_booking_milestones` returned 3 with 400,000 / 240,000 / 160,000 due today /
  2027-03-06 / 2027-03-20 on an 800,000 fee; booking totals read 800,000 / 0; a second seed
  and a zero-fee seed were refused; `anon` has no table SELECT on `vendors`, cannot read
  `phone`, but can read `business_name`.
- Live catalog: 7 new invite columns with the token default; ACLs checked (`get` / `mark` /
  `decline` = anon + authenticated, `claim` = authenticated only); `anon` has no privilege
  on `vendor_payout_accounts`; `vendor_busy_dates` granted to anon.
- Live data probes, rolled back with `raise exception`: a real plan produced a full
  proposal through `get_external_invite`; a claim returned `created_profile: true`, status
  `accepted`, `claimed_by` set, vendor `pending`, `vendor` role granted.
- Conversion probe (rolled back): booking created with `client_id` = the RFP sender and the
  claimed vendor, `agreed_fee` 450,000, status `PENDING_VENDOR_CONFIRMATION`; budget row in
  `Catering` with `estimated`/`actual` 450,000 and `paid` 0; a second call returned
  `already_converted: true` with one booking for the plan; a fee edit to 500,000 moved both
  the expense and `agreed_amount`; a stranger's call was refused.
- Activation probe (rolled back) on a real profile with no vendor row: `created: true`, a
  `pending` vendor in `Caterer`/`Lekki` and one `vendor` role; a second call returned
  `created: false`, kept the original name and left a single vendor row. ACL checked:
  `activate_vendor_workspace` is authenticated-only.
- Payment-schedule probes (rolled back): deposit 300,000 paid → booking 300,000/300,000;
  adding a 200,000 balance → 500,000/300,000; a 50,000 part payment → 350,000 received;
  deleting the balance → 300,000/300,000; overpaying a milestone refused; a direct
  `amount_received` write refused once `0021` scoped the bypass; cancelling as the plan
  owner still succeeded with a schedule present.
- Call sheet: `npx vitest run src/lib/call-sheet.test.ts` → 13/13 (status filtering,
  earliest live appointment, cancelled appointments ignored, booking-time fallback, missing
  arrival, note collection, location de-duplication, vendor/programme ordering, booking and
  vendor-only tagging, unconfirmed vendors staying whole-day, Lagos time). The downloaded
  HTML was not opened in a browser.
- Trust/payments: `npx vitest run src/lib/vendor-verification.test.ts` → 4/4 (Eloity and
  the other hosts accepted, look-alike domains rejected, normalisation, 40-second deadline);
  `src/lib/payment-schedule.test.ts` → 10/10 (50/30/20 split, progress-date clamping, odd
  fee rounding).
- Dev server restarted with both preview hosts allow-listed; `/`, `/vendors` and
  `/invites/rfp_…` returned 200.

Not checked: a signed-in click-through of the admin desks, the claim flow in a real
browser, OTP/Google sign-in on the new project, and charts under production volume (the
project has little data).

## Still open

1. **Real escrow and paid tiers** — `seed_booking_milestones` records the 50/30/20 schedule
   but no money moves through the platform. A licensed PSP (Paystack/Flutterwave splits or
   OPay-style hold), KYC, webhooks and a settlement ledger are needed before "held in
   escrow" can be claimed; couple passes and vendor Pro tiers need an entitlements table and
   server-side enforcement. See [product-model-2026-12-02.md](product-model-2026-12-02.md).
2. **Delivery gateways** — Termii SMS, WhatsApp Business templates and email. Each needs a
   provider key plus one server function that takes an invite id and reads the token; the
   current deep-link flow needs no shape change. Delivery today happens from the planner's
   own phone, and the UI says so.
3. **Vendor suspension / blacklisting** — only `pending`, `approved`, `declined` exist, so
   the admin desk offers Reopen instead.
4. **Configurable budget weights** — starter allocations still live in `src/lib/budget.ts`
   and would need a `budget_starter_allocations` table.
5. **Planner inquiry desk** — one inbox across every client plan for external invites.
6. **Supabase dashboard settings** (Auth Site URL, redirect allowlist, SMTP, Google
   provider) are still to be set in the dashboard; they cannot be changed from the repo.
