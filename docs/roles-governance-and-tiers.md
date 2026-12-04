# Two roles, vendor governance and paid tiers

Shipped on 3 December 2026 and applied to the live project (`cgrobpzgtoztiwgjcacy`). This
document covers the three changes that came together: one sign-up path per audience, the
statuses an administrator can put a vendor into, and the two paid tiers the database now
understands.

Related: [content-and-legal.md](content-and-legal.md) for the content routes and the reserved
slug rule, [vendor-planner-onboarding.md](vendor-planner-onboarding.md) for the planner
workspace itself, [payment-schedule.md](payment-schedule.md) for the money the platform only
records.

## 1. Two roles: couple and vendor

The platform has two audiences, so it now has two sign-up journeys. Event planners were a
third tab but always received the `vendor` role, so they are vendors who fill in a few extra
fields.

- `ROLE_OPTIONS` in `src/components/register-roles.tsx` holds two entries: **Couple (Client)**
  at `/register/couple` and **Wedding Vendor & Planner** at `/register/vendor`. `RoleTabs`
  is a two-column toggle and `RoleCards` the two-card hub, shared by every registration page.
- `/register/vendor` accepts `?category=` (`validateSearch`) and preselects that category.
  Choosing `Event Planner` — as the primary category or one of the two additional ones —
  reveals **planner credentials**: `cac_number`, `years_experience` (whole years, 0–70) and
  `planning_packages` (multi-select from `PLANNER_PACKAGES`). The signup metadata then sends
  `account_type: 'planner'` plus those fields, so `handle_new_user()` provisions the same
  `vendor` role and `Event Planner` category as before.
- `/register/planner` is a redirect (`beforeLoad` → `redirect` with `replace: true`) to
  `/register/vendor?category=Event+Planner`, so every old link, email and seeded content CTA
  still lands on a working form with the category already chosen.
- Homepage: the hero keeps the content-driven primary CTA and one secondary button,
  **LIST YOUR BUSINESS** (`/register/vendor`); the fallback “join” cards are two (couples,
  vendors & planners) instead of three, and the grid follows the number of cards. The
  homepage copy itself remains editable in the admin editor, and a stored
  `/register/planner` link keeps working through the redirect.

The `vendor` role, the workspace toggle and `profiles.default_workspace` are unchanged:
planners are still vendors in `user_roles`, and a planner account still gets the Client
Wedding Plans tab (`/vendor?tab=clients`).

## 2. Vendor governance: suspended and blacklisted (`0025`)

`vendors.status` gains two values:

| Status | Meaning | Public search | New booking requests |
| :--- | :--- | :--- | :--- |
| `pending` | Application awaiting review or verification | hidden | allowed (the request is the vendor's to accept) |
| `approved` | Live | shown | allowed |
| `declined` | Application refused | hidden | allowed |
| `suspended` | Temporary hold — a dispute, non-compliance, a profile that needs work | hidden | **refused** |
| `blacklisted` | Permanent revocation — fraud, failure to appear | hidden | **refused** |

- `vendors_status_check` is replaced with the five values; `status_reason text` and
  `status_updated_at timestamptz` are added.
- `vendors_guard()` keeps the rule that only `system_admin` may change a status (the 40-second
  verified pipeline may still approve its own pending row), and adds two things: a
  `declined`, `suspended` or `blacklisted` transition requires a non-empty `status_reason`,
  and `status_updated_at` is set by the trigger. Reinstating (`approved` or `pending`) clears
  `status_reason` so a stale reason is never read as the current state.
- Visibility is unchanged by design: the public policy is still `status = 'approved'`, so a
  suspended or blacklisted vendor leaves search, the vendor page and the plan vendor tab at
  once — no extra code path to keep in step.
- `bookings_vendor_accepting` (BEFORE INSERT on `bookings`) refuses a new booking for a
  suspended or blacklisted vendor, and `bookings_guard` refuses re-opening a request
  (`PENDING_VENDOR_CONFIRMATION`) for one. Existing bookings stay workable so a dispute or a
  final payout can be finished; only *new* requests are blocked.
- Admin desk (`/admin/vendors`): filter pills for all five statuses, and per vendor
  **Suspend** (prompts for a reason), **Blacklist** (reason, then a high-friction
  confirmation) and **Reinstate** for a vendor that is currently off, plus Approve, Decline
  and Reopen as before. The reason and its date are printed on the card.
- Vendor studio: a suspended or blacklisted vendor sees an alert banner with the reason, the
  date, and the support email (`9jaweddingplanner@gmail.com`) to appeal. Their bookings,
  chats and payments stay visible.

## 3. Paid tiers (`0026`)

### The table

`user_entitlements` records what an account has paid for:

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | uuid | primary key |
| `user_id` | uuid | references `auth.users`, cascade delete |
| `tier` | text | `couple_wedding_pass`, `vendor_pro_monthly`, `vendor_pro_annual` |
| `status` | text | `active`, `expired`, `cancelled` |
| `starts_at` | timestamptz | defaults to now |
| `expires_at` | timestamptz | `NULL` for the one-off pass; calculated for subscriptions |
| `payment_reference` | text | unique, so a transfer cannot be recorded twice |
| `amount_paid` | numeric | `>= 0` |
| `created_at` | timestamptz | defaults to now |

RLS: a signed-in user may SELECT their own rows, and a `system_admin` may read all of them.
There is **no** client INSERT/UPDATE policy — a tier is written by the platform (service role)
or an administrator, never by the account that benefits from it.

### The rules

`has_active_entitlement(user, tier)` is the single decision point: active status **and** an
`expires_at` that is either null or in the future. `has_vendor_pro(user)` is true for either
Pro cadence. `src/lib/entitlements.ts` mirrors both for the UI — change them together.

| Tier | Price | What the database does |
| :--- | :--- | :--- |
| Couple Wedding Pass | ₦5,000 once | `plan_edit_limit` skips the 10-edits-a-day cap (edits are still logged for the meter); `ai_message_limit` skips the 30-questions-a-day cap. |
| Vendor Pro (monthly) | ₦5,000 / month | `portfolio_images_limit` allows 20 images per portfolio post instead of 10; the vendor is returned by `pro_vendor_ids()` so search sorts it to the top and the card shows the Pro badge. |
| Vendor Pro (annual) | ₦45,000 / year | The same as monthly. |

`pro_vendor_ids()` is `SECURITY DEFINER`, granted to `anon` and `authenticated`, and returns
**vendor ids only** — enough for `useVendorSearch` to sort and badge, without exposing any
billing. The search caches that answer (`fetchProVendorIds` / `PRO_VENDOR_QUERY_KEY` in
`src/lib/pro-vendors.ts`, five minutes, refreshed by the admin desk's writes) so refining a
filter or typing a keyword never calls the RPC again; a failed lookup means no boost, never a
failed search. `portfolio_posts` keeps an outer table check of 1–20 images; the smaller free-tier
limit is a trigger so it cannot be bypassed by writing to the table directly.

### The UI

- `PricingPanel` (`src/components/entitlements.tsx`) is shown on the couple dashboard
  (`/plans`) and in the vendor studio Payments tab: exact price, what the tier does, an
  “Active · N days left” pill when it is live, and — when it is not — the transfer
  instructions and the support email. There is no card gateway by design, so the call to
  action is a mailto, not a checkout button; an administrator records the payment reference.
- The daily usage meters on plan edit and the AI planner say “Unlimited … with your Couple
  Wedding Pass” when the pass is live, instead of counting down to a cap that no longer
  applies (the database is still the authority).
- The vendor studio's portfolio form takes its per-post limit from the tier (10 or 20), and
  the header shows a **Pro** pill when Pro is active.

### The admin desk (`0027`)

`/admin/entitlements` ("Paid tiers" in the admin sidebar) is how a transfer becomes a live
tier. There is still no client INSERT/UPDATE policy on `user_entitlements`; the desk calls
four definer functions, each gated on `system_admin`:

| Function | What it does |
| :--- | :--- |
| `admin_find_accounts(_q)` | searches the `auth.users` email and `profiles.full_name` (3+ characters) and returns id, email, name and active tiers — the browser never reads `auth.users` directly |
| `admin_grant_entitlement(_user, _tier, _amount, _reference, _months)` | records one payment as a new `active` row; the Couple Pass gets no expiry, Pro gets the tier's standard term (1 or 12 months) unless `_months` says otherwise; a duplicate `payment_reference` is refused |
| `admin_extend_entitlement(_id, _months)` | pushes one row's expiry forward from the later of its expiry and today, so an expired tier starts fresh and a live one gains exactly the paid time |
| `admin_revoke_entitlement(_id)` | sets `cancelled`: the row stays in the ledger and the privilege stops immediately |

A row is a payment, not a subscription. A renewal inserts a row, and every privilege reads
`has_active_entitlement()`, which is satisfied by any active unexpired row for that tier. The
screen shows the selected account's whole ledger with extend/revoke actions, and the last 25
records across the platform. A successful write awaits a reload of that account's ledger and
of the search result before re-enabling the buttons, and the selected account's active-tier
pills are derived from those ledger rows — so a grant, extension or revocation shows up in
place instead of leaving the old pills (and a "second payment needed" impression) on screen.
The Pro-id cache is invalidated in the same pass, so the search boost and badge follow.

The ledger carries a payment's history, not just its date. `0028` adds `recorded_by` /
`recorded_by_email`, `extended_by` / `extended_by_email` / `extended_at` and `revoked_by` /
`revoked_by_email` / `revoked_at`; the three definer functions fill them from `auth.uid()` and
snapshot the admin's email from `auth.users` at the moment of the write, so a later address
change cannot rewrite who took a payment. The desk prints the trail under each row ("Recorded
by … · Extended … by … · Revoked … by …"); rows recorded before `0028` have no actor and read
"Recorder not recorded". These columns are not client-writable — `authenticated` still holds
SELECT only, and every write goes through a `system_admin`-gated function.

The vendor (`/admin/vendors`) and planner (`/admin/planners`) desks show the same tier, so an
admin can see at a glance who is paying and why a listing ranks first: `useVendorProTiers()` in
`src/lib/pro-vendors.ts` reads the live Pro rows under the admin SELECT policy (a 60-second
stale window, and the paid-tier desk invalidates it after a write) and `ProPill` prints
"Pro · monthly / annual · until <date>" beside the status. A paid vendor whose status is not
`approved` is labelled "paid, not in search until approved" — that is the exact distinction
between paying and being boosted, since `pro_vendor_ids()` only counts approved vendors.

## 4. Administrator access (`0029`)

`system_admin` is the only role that can moderate vendors, record payments or edit the platform,
and it used to be grantable only by hand in SQL. Migration `0029` adds `user_roles.granted_at`
and three definer functions:

| Function | What it does |
| :--- | :--- |
| `admin_list_admins()` | admin id, email, profile name, the date the role was recorded and the pre-tracking flag, untracked rows first |
| `admin_grant_admin_role(_email)` | finds the existing account by email and inserts `system_admin` with `granted_before_tracking = false`; promoting an existing admin leaves their row alone |
| `admin_revoke_admin_role(_user_id)` | deletes the role, refuses self-revocation and refuses an account that is not an admin |

`/admin/admins` is the only UI: a list, an email field with a **Grant admin access** button and a
**Revoke** button with a confirmation. `user_roles` is still read-only to clients — its only
policy is the owner read — so the role cannot be granted from the browser; the functions are
gated on `has_role(auth.uid(), 'system_admin')` and run as the definer because they read
`auth.users`. `granted_at` is when the role was recorded. The administrators who already held
the role when `0029` ran carry that migration's timestamp, so `0030` adds
granted_before_tracking, backfills it for every admin row that existed at the time, and returns
it from `admin_list_admins`. The desk shows a **Before tracking** pill and says “exact date not
recorded” instead of presenting the migration date as a grant date; new grants are
`false` and show their real date. Migration `0030` is the only place that sets the flag to
true.

Vendor outreach (templates, Resend/Termii delivery and the daily caps) is documented in
[outreach-and-communications.md](outreach-and-communications.md).

## Migrations and types

| Migration | Purpose | Live |
| :--- | :--- | :--- |
| `0025_vendor_governance.sql` | five vendor statuses, `status_reason` / `status_updated_at`, reason-enforcing `vendors_guard`, `bookings_vendor_accepting`, `bookings_guard` re-open check | applied |
| `0026_monetisation_entitlements.sql` | `user_entitlements` + RLS, `has_active_entitlement`, `has_vendor_pro`, limit bypasses, `portfolio_images_limit`, `pro_vendor_ids` | applied |
| `0027_admin_entitlements.sql` | `admin_find_accounts`, `admin_grant_entitlement`, `admin_extend_entitlement`, `admin_revoke_entitlement` (all `system_admin`-only) | applied |
| `0028_entitlement_audit.sql` | acting-admin columns (`recorded_by` / `extended_by` / `revoked_by` with email snapshots and timestamps) and the three write functions rewritten to stamp them | applied |
| `0029_admin_outreach.sql` | `user_roles.granted_at`, admin-role functions, `client_outreach_logs`, daily caps and outreach functions, seeded RFP templates | applied |
| `0030_admin_grant_tracking.sql` | `user_roles.granted_before_tracking`, backfill for pre-tracking admin grants, `admin_list_admins` returning the flag | applied |

`src/integrations/supabase/types.ts` gained `user_entitlements` (Row/Insert/Update), the two
new `vendors` columns, and the three new functions, plus the four admin entitlement functions
from `0027`, the eight audit columns from `0028`, and the three admin-role functions plus the
outreach functions and `user_roles.granted_at` from `0029`, and the pre-tracking flag from
`0030`. Snapshots `meta/0025_snapshot.json` through `meta/0030_snapshot.json` chain onto `0024`;
`npx drizzle-kit check` stays clean with 30 migrations.

The two migrations were applied as separate tracked versions. Sent in parallel they collide
on the same migration timestamp (`schema_migrations_pkey`), so apply them one at a time.

## Verification

- `npm run build` → 0, `npx tsc --noEmit` → 0, `npx drizzle-kit check` → clean.
- `npx vitest run src/lib/content.test.ts src/lib/entitlements.test.ts src/lib/vendor-contact.test.ts`
  → 36/36. The new cases cover the reserved-slug paths (`/p/<slug>`), `rendersAtPrefixedSlug`,
  `slugHint`, active/expired/cancelled entitlements, either Pro cadence, the portfolio limit
  and `daysRemaining`.
- Live schema read-back after applying: `user_entitlements` exists with RLS on; the five new
  functions and both triggers exist; `vendors_status_check` lists the five statuses;
  `portfolio_posts_check` is 1–20; `pro_vendor_ids()` returns an empty set (nobody has a tier
  yet, so no vendor is boosted).
- Dev-server probes (`curl`, SSR HTML): `/register` → 200, `/register/planner` → 307 to
  `/register/vendor?category=Event+Planner`, that URL → 200.
- Not checked: the registration forms with a real signup (no browser session), the admin
  vendor desk actions against a real vendor, a suspended vendor's studio banner, an actual
  transfer being recorded, and the Pro sort with a Pro vendor present (there is no Pro vendor
  yet).

## Follow-ups

1. ~~**Recording a payment** has no screen yet.~~ **Closed on 3 December** — `/admin/entitlements`
   records the tier, amount, reference and term, and extends or revokes an existing one.
2. **Document exports** (branded call sheet PDF, budget dossier) and **vendor revenue
   statements** were in the original plan but are not built, so they are deliberately absent
   from `COUPLE_PASS_BENEFITS` / `VENDOR_PRO_BENEFITS` — the pricing panel sells only what the
   database grants. Add the feature first, then the bullet.
3. **No recurring billing**: an annual or monthly row simply expires; nothing renews it.
4. **Refunds** are a revoke plus an offline refund: the desk cancels the tier and keeps the
   payment in the ledger, but there is no partial-refund or proration calculation.
