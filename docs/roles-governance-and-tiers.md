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
billing. `portfolio_posts` keeps an outer table check of 1–20 images; the smaller free-tier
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

## Migrations and types

| Migration | Purpose | Live |
| :--- | :--- | :--- |
| `0025_vendor_governance.sql` | five vendor statuses, `status_reason` / `status_updated_at`, reason-enforcing `vendors_guard`, `bookings_vendor_accepting`, `bookings_guard` re-open check | applied |
| `0026_monetisation_entitlements.sql` | `user_entitlements` + RLS, `has_active_entitlement`, `has_vendor_pro`, limit bypasses, `portfolio_images_limit`, `pro_vendor_ids` | applied |

`src/integrations/supabase/types.ts` gained `user_entitlements` (Row/Insert/Update), the two
new `vendors` columns, and the three new functions. Snapshots `meta/0025_snapshot.json` and
`meta/0026_snapshot.json` chain onto `0024`; `npx drizzle-kit check` stays clean with 26
migrations.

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

1. **Recording a payment** has no screen yet: an administrator records
   `user_entitlements` today only through the database/service role. A small admin desk
   (amount, tier, reference, expiry) is the obvious next step.
2. **Document exports** (branded call sheet PDF, budget dossier) and **vendor revenue
   statements** were in the original plan but are not built, so they are deliberately absent
   from `COUPLE_PASS_BENEFITS` / `VENDOR_PRO_BENEFITS` — the pricing panel sells only what the
   database grants. Add the feature first, then the bullet.
3. **No recurring billing**: an annual or monthly row simply expires; nothing renews it.
4. **Refunds and cancellations** are a manual edit of `status` / `expires_at`.
