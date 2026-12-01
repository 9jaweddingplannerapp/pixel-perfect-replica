<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules
- Every plan-scoped table carries `plan_id`; RLS uses `owns_plan(plan_id)` so data never mixes between wedding plans.
- Booking status transitions are enforced by the `bookings_guard` DB trigger; `src/lib/booking-rules.ts` mirrors it for UI only — change both together.
- Vendor approval status can only be changed by `system_admin` (enforced in `vendors_guard` trigger); roles live in `user_roles`, set by the signup trigger (never admin).
- Never name route files `*.client.*` or `*.server.*` — TanStack import protection blocks them.
- AI planner runs in `src/lib/ai.functions.ts` (authenticated server fn) and saves every turn to `ai_messages`.
- Messages are per booking (`booking_messages`); access via `is_booking_participant`; images in private `message-images` bucket under `<booking_id>/` and shown with signed URLs.
- Appointments belong to a booking; `appointments_fill` trigger copies plan/vendor/client from the booking and auto-marks time changes as rescheduled; RLS via `is_booking_participant`.
- Notifications are created only by DB triggers via `notify()` (skips the actor, dedupes on `(user_id, dedupe_key)`); clients may only mark them read.
- Portfolio images live in the private `portfolio` bucket under `<vendor_id>/` (public buckets are blocked); show them with signed URLs. Services are rows in `vendor_services`.
- Reviews: one per COMPLETED booking in `vendor_reviews`; `vendor_reviews_guard` trigger enforces completion and limits vendors to editing `vendor_reply` only.
- Event Planners onboard at `/register/planner`; `handle_new_user()` gives them the `vendor` role and guarantees the `Event Planner` category. Never offer `Event Planner` as a plain vendor category.
- Booking attribution: `bookings.planner_id` and `planner_name` are filled from `wedding_plans.planner_id` by `bookings_plan_attribution` and are immutable in `bookings_guard`. `client_id` stays the account that requested the booking.
- Vendor payout details live in `vendor_payout_accounts` (never on `vendors`, which is public): RLS allows the owner, admins, and couples/planners with a booking for that vendor. `src/lib/package.ts` reads them separately. The platform never collects or holds funds.
- Vendor blackout dates live in `vendor_unavailability` (owner-only RLS); public search reads only the `vendor_busy_dates` view (vendor_id + date) and hides blocked vendors for that date.
- The admin portal (`/admin/*`) uses `AdminShell`, not `DashboardShell`; metrics come from the `get_platform_analytics()` RPC, and admin reads rely on `system_admin` SELECT policies. Admin writes stay behind `has_role` checks in definer functions.
- Vendor search filters (`Filters` in `src/components/vendor-filters.tsx`) are shared by `/vendors` and the in-plan vendor tab. Price tier is `vendors.price_tier` with a parsing fallback in `src/lib/vendor-search.ts`; the plan tab pre-fills state/city from the plan.
- Vendor cards must print what the filters select on: `useVendorSearch` attaches `rating: { average, count }` from one `vendor_reviews` query per page (`summariseRatings` in `src/lib/vendor-search.ts`), and `social_verified` renders the Verified badge. The keyword box keeps a local draft and commits after `KEYWORD_DEBOUNCE_MS` (350 ms) — keep that pattern so search does not query on every keystroke.
- Printable day-of call sheet: `src/lib/call-sheet.ts` joins confirmed bookings (`CONFIRMED`/`IN_PROGRESS`/`COMPLETED` only), the earliest non-cancelled appointment per booking (falling back to `requested_at`, never invented) and the plan timeline as a shared running order, printed in Africa/Lagos time. Keep `buildCallSheet` pure and tested; timeline items are not vendor-tagged, so the programme stays plan-wide.
- Booking payments live in `booking_payments` (deposit | milestone | balance, `amount` due, `paid` received, `due_date`). When a booking has any milestone, `bookings.agreed_fee` and `amount_received` are trigger-owned: `sync_booking_payment_totals` rewrites them and `bookings_guard` rejects direct writes (the `app.payment_split` bypass is scoped to the synced booking id and cleared immediately — keep it that way). Record money through `PaymentSchedule`, never by updating the booking totals, and keep `src/lib/payment-schedule.ts` plus the package/dossier columns in step.
- One account, several workspaces: `profiles.default_workspace` (`couple` | `vendor`) stores the sign-in landing and only wins when the account has the `vendor` role (`landingPath` in `src/lib/workspaces.ts`). Every registration page shares `RoleTabs`/`RoleNote` from `src/components/register-roles.tsx` — never add a registration form without a tab. Adding a business workspace happens in-app through `activate_vendor_workspace` (definer, because `vendors` has no client INSERT policy) via `WorkspaceActivation`; it creates the same `pending` row and `vendor` role as signup. Workspace chrome derives from the URL with `workspaceForPath()`, and vendor tabs are deep-linkable as `/vendor?tab=bookings|calendar|payments|services`.
- External vendor requests are deal tokens, not emails: `external_vendor_invites.invite_token` (`rfp_…`) is served publicly through `get_external_invite` / `mark_external_invite_viewed` / `claim_external_invite` / `decline_external_invite`. The guard treats the token, `viewed_at` and `claimed_*` as server-owned (the RPCs set `app.invite_claim`), and a claim provisions a `pending` vendor row plus the `vendor` role. Never add planner contact details to the proposal payload and never create a booking from a claim. A claim becomes a booking only through `convert_external_invite_to_booking` (the couple or planner accepts), which keeps `bookings.client_id` as the RFP sender and mirrors `agreed_amount` into one `budget_items` row; `sync_invite_booking_budget` follows later fee edits so the budget never drifts from the booking.
