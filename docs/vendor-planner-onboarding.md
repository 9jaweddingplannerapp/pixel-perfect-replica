# Vendor & Event Planner onboarding, payouts and booking sync

This is the implementation record for the vendor/planner work that followed the
30 Nov 2026 Supabase switch. It covers the split registration flow, Nigerian payout
details, and three-way booking attribution.

## 1. Three join paths

`/register` now offers three journeys instead of two:

| Route | What it creates | Notes |
| :--- | :--- | :--- |
| `/register/couple` | `user_roles.role = 'client'` | Unchanged. Couples plan their own wedding. |
| `/register/vendor` | `user_roles.role = 'vendor'` + a `vendors` row | Primary service category. The `Event Planner` entry is filtered out of this form. |
| `/register/planner` | `user_roles.role = 'vendor'` + a `vendors` row with the `Event Planner` category | Collects CAC/RC number, years in planning, package types and up to two extra categories. |

The planner route sends `account_type: "planner"` in the signup metadata.
`handle_new_user()` reads it and guarantees `Event Planner` is in `vendors.categories`,
so planner-only UI (`Client Wedding Plans` tab, `/plans/new?client=true`) unlocks
without an admin step. RLS and the daily plan-edit limit are unchanged.

Planner package vocabulary lives in `src/lib/planner.ts` (`PLANNER_PACKAGES`).

## 2. Payout details (migration `0013`)

`vendors` gained:

- `bank_name`, `account_number`, `account_name` — the Nigerian account clients pay into.
- `cac_number`, `years_experience`, `planning_packages` — planner credentials.

`account_number` is constrained to 10 digits (NUBAN) or `NULL`. Vendors edit these on
the **Profile** tab; the **Payments** tab shows the current payout account or asks for
one. Both printable documents (`src/lib/package.ts`) now carry a payment destination:

- The couple's package gains a **Where to pay** table (bank, account number, account
  name, balance per contracted vendor).
- The vendor's client dossier prints its own payout account in the header.

The platform never collects or holds funds; the transfers stay direct between client
and vendor.

## 3. Booking attribution between couple, planner and vendor

Three-way read access already existed: `owns_plan(plan_id)` covers the plan owner, the
linked couple (`couple_user_id`) and the assigned planner (`planner_id -> vendors.user_id`),
and every booking/message/appointment policy routes through it or
`is_booking_participant()`.

What was missing was attribution, so `0013` adds:

- `bookings.planner_id` (FK to `vendors`) and `bookings.planner_name` (snapshot).
- `bookings_plan_attribution` — a `BEFORE INSERT` trigger that copies the plan's lead
  planner (and fills `couple_names` when the dialog leaves it blank).
- `bookings_guard` now treats `planner_id` as immutable provenance, like `client_id`,
  `vendor_id` and `plan_id`.
- `notify_booking_party()` now notifies **all** plan members (couple account, linked
  couple, lead planner) plus the hired vendor on new requests, status changes,
  messages and appointments. `notify()` still skips the actor and dedupes per user.

The vendor dashboard labels such requests: *"Booked by <planner> (Event Planner) —
couple and planner share this booking and chat"*.

`client_id` intentionally stays the account that pressed **Request booking**; it is the
audit trail, not the couple identity. The couple is `wedding_plans.couple_user_id`.

## 4. Still open (not built here)

From the audit, in rough priority order:

1. **Vendor blackout dates** — `unavailability_dates` table and date-aware search so
   off-platform bookings stop showing as available.
2. **Timeline vendor tagging** — `plan_timeline.vendor_id` / `booking_id` plus a
   day-of call sheet export per vendor.
3. **Milestone invoicing** — deposit / milestone / balance schedule with due dates on
   top of the existing `agreed_fee` / `amount_received` tracker.
4. **Planner inquiry desk** — one inbox across every client plan for external vendor
   invites.
5. **Vendor team view per plan** — confirmed, pending and external vendors with budget
   allocation vs quote in one place.

## 5. Verification notes

- Apply `drizzle/migrations/0013_vendor_planner_onboarding.sql` to the project
  (`cgrobpzgtoztiwgjcacy`) before deploying; the UI reads the new columns.
- `npx drizzle-kit check` must list 14 migrations.
- Build first (it regenerates `src/routeTree.gen.ts` for `/register/planner`), then
  `npx tsc --noEmit`.
