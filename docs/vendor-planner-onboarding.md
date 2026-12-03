# Vendor & Event Planner onboarding, payouts and booking sync

This is the implementation record for the vendor/planner work that followed the
30 Nov 2026 Supabase switch. It covers the split registration flow, Nigerian payout
details, and three-way booking attribution.

## 1. Two join paths (planner merged into the vendor form, 3 December 2026)

> **Changed on 3 December 2026.** The planner journey below was folded into the vendor form,
> so `/register` offers **two** journeys again: Couple (Client) and Wedding Vendor & Planner.
> `/register/vendor` now *offers* `Event Planner` as a category and reveals the planner
> credentials (CAC/RC, years in planning, packages) when it is chosen; `/register/planner` is
> a redirect to `/register/vendor?category=Event+Planner`. Everything downstream — the
> `vendor` role, the guaranteed `Event Planner` category, `account_type: "planner"` — is
> unchanged. See [roles-governance-and-tiers.md](roles-governance-and-tiers.md#1-two-roles-couple-and-vendor).
> The table below records the original three-route build.

`/register` originally offered three journeys instead of two:

| Route | What it creates | Notes |
| :--- | :--- | :--- |
| `/register/couple` | `user_roles.role = 'client'` | Unchanged. Couples plan their own wedding. |
| `/register/vendor` | `user_roles.role = 'vendor'` + a `vendors` row | Primary service category; `Event Planner` was filtered out of this form (no longer). |
| `/register/planner` | `user_roles.role = 'vendor'` + a `vendors` row with the `Event Planner` category | Collected CAC/RC number, years in planning, package types and up to two extra categories; now a redirect. |

All the journeys are presented by one shared selector (`RoleTabs` on each form,
`RoleCards` on `/register`) plus a note that the choice only sets the primary workspace —
the same vendor/planner workspace can also be activated later on an existing account. See
[workspace-switching.md](workspace-switching.md).

A planner signup sends `account_type: "planner"` in the signup metadata.
`handle_new_user()` reads it and guarantees `Event Planner` is in `vendors.categories`,
so planner-only UI (`Client Wedding Plans` tab, `/plans/new?client=true`) unlocks
without an admin step. RLS and the daily plan-edit limit are unchanged.

Planner package vocabulary lives in `src/lib/planner.ts` (`PLANNER_PACKAGES`).

## 2. Payout details (migrations `0013`, `0014`)

`vendors` gained `cac_number`, `years_experience` and `planning_packages` (planner
credentials). Payout details were first added as columns there, then moved because
`vendors` is publicly readable for approved profiles.

They now live in **`vendor_payout_accounts`** (`vendor_id` PK, `bank_name`,
`account_number` with a 10-digit NUBAN check, `account_name`, `updated_at`). RLS:

| Who | Access |
| :--- | :--- |
| Anonymous | none — `anon` has no privilege on the table |
| Vendor owner | read and write their own row |
| Couple or planner with a booking for that vendor | read (`owns_plan(booking.plan_id)` or `booking.client_id`) |
| `system_admin` | read |

Saving a vendor is not enough to reveal the account; a booking must exist. Vendors edit
the account on the **Profile** tab and see it on **Payments**. `src/lib/package.ts`
fetches payouts separately (RLS filters them) and prints them:

- The couple's package gains a **Where to pay** table for contracted vendors only.
- The vendor's client dossier prints its own payout account in the header.

The platform never collects or holds funds; transfers stay direct.

## 2b. Blackout dates (migration `0014`)

`vendor_unavailability` (`vendor_id`, `date`, private `reason`, unique per vendor/day)
is managed from the vendor **Calendar** tab. RLS is owner-only plus admin read.

Search reads the **`vendor_busy_dates`** view (`vendor_id`, `date` only, no reason),
which is granted to `anon` and `authenticated`. The public vendor search gained an
**Available on** date filter; vendors with a blocked date are excluded from that day's
results (`src/components/vendor-card.tsx`).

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

1. **Timeline vendor tagging** — `plan_timeline.vendor_id` / `booking_id` plus a
   day-of call sheet export per vendor.
2. **Milestone invoicing** — deposit / milestone / balance schedule with due dates on
   top of the existing `agreed_fee` / `amount_received` tracker.
3. **Planner inquiry desk** — one inbox across every client plan for external vendor
   invites.
4. **Vendor team view per plan** — confirmed, pending and external vendors with budget
   allocation vs quote in one place.
5. **Configurable budget weights** — starter allocations still live in
   `src/lib/budget.ts`; see `docs/admin-portal.md`.

## 5. Verification notes

- Apply `0013`, `0014` and `0015` to the project (`cgrobpzgtoztiwgjcacy`) before
  deploying; the UI reads the new columns, tables and RPCs.
- `npx drizzle-kit check` must pass with 16 migrations.
- Build first (it regenerates `src/routeTree.gen.ts` for `/register/planner`), then
  `npx tsc --noEmit`.
