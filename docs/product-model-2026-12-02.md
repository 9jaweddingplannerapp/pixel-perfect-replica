# Product model — structure, trust and pricing direction

This records the product decisions from the 2 December 2026 brief and marks honestly what
is **implemented**, what is **policy only**, and what is **roadmap** (not built, not
billed).

## Structure: couples, planners, vendors

**Couples** — creating a plan is not an empty form: `plans.new.tsx` writes the plan and
immediately seeds the Nigerian budget split for the chosen wedding type (`seedBudgetItems`),
so the couple lands on a funded budget, a countdown to the date, a checklist they can edit
and the ceremonial timeline. The day-of programme has a one-click starter
(`seedProgram`). *Implemented at plan creation.*

An **automatic blueprint at signup**, before the couple creates a plan (auto-created
wedding plan, pre-split traditional + white budgets, pre-seeded checklist), is **roadmap**.
`handle_new_user` currently creates the profile and roles only. Doing this automatically
would need a default wedding type/date (or a draft plan state) and a decision about what a
second plan means, so it is not faked here.

**Event planners** are vendors under the `Event Planner` category, never a separate
account type. They register at `/register/planner`, get the `vendor` role, and are
guaranteed the category by `handle_new_user`; `MAX_VENDOR_CATEGORIES` keeps them from
being offered as a plain vendor category. A couple can browse the directory, book a
planner, and that planner takes over the plan through the handoff/claim flow
(`create_plan_handoff`, `claim_plan`) and `bookings.planner_id` attribution.
*Implemented.*

**Vendor tier placement** (priority at the top of search in state + category) is
**roadmap**: `vendors.price_tier` exists and drives filters, but there is no paid ranking,
no `subscription` table and no billing provider. Nothing today can be bought.

## Verification and contact

- Eloity added to the 40-second social approval; phone numbers private to sign-in.
  *Implemented* — see [vendor-trust-and-contact.md](vendor-trust-and-contact.md).
- No public WhatsApp/working-hours blocks, no ads. *Policy, enforced by the schema and UI
  copy above.*
- Official support email: `9jaweddingplanner@gmail.com`. *Implemented in
  `src/lib/contact.ts`.*

## Money: the milestone model

Nigerian vendors cannot work with 0% upfront, so the schedule is:

| Stage | Share | Due | Why |
| :--- | :--- | :--- | :--- |
| Procurement deposit | 50% | On booking | Foodstuff, fabric, flowers, date lock |
| Progress payment | 30% | 1–2 weeks before the wedding | Tasting, final headcount, fittings |
| Completion balance | 20% | On the wedding day | Leverage until service is delivered |

*Implemented:* `seed_booking_milestones()` (migration `0022`) creates exactly this split
from the agreed fee, with the progress date clamped so it is never in the past; the payment
schedule UI and both PDFs show it. See [payment-schedule.md](payment-schedule.md).

*Roadmap, deliberately not faked:* actual escrow. The platform **records** the schedule and
the amounts received; it does not collect, hold or release funds, and there is no payment
gateway, wallet or bank integration. Calling the 20% "held in escrow" today would be
untrue, so the UI says the money moves directly between couple and vendor and the platform
keeps the record. Real escrow needs a licensed PSP (Paystack/Flutterwave split payments or
an OPay-style hold), KYC, webhooks and a settlement ledger — a separate project.

## Pricing direction (roadmap, no code)

- **Couples:** one-off wedding pass (₦3,500–₦5,000) rather than a subscription — unlimited
  edits, multi-ceremony tracking, call sheet/dossier downloads, aso-ebi tracker. Today the
  free plan already allows 1 plan and a daily edit cap (`plan_edit_log`, `my_usage_today`);
  a paid pass would need an entitlements table **and must not be enforced by client code**.
  Important: the call sheet and dossier are currently free — putting them behind a pass is
  a product decision that changes existing behaviour, so it is not done here.
- **Vendors/planners:** free profile with 3 active (unanswered) inquiries and 15 portfolio
  images; Pro (≈₦5,000/month or ₦45,000/year) for priority placement, no inquiry cap and
  20 images per post with no total cap. Both free limits are enforced in the database since
  migration `0036` (`bookings_inquiry_cap`, `portfolio_total_limit`); tiers live in
  `user_entitlements`.

## What this brief changed in code

| Change | Files |
| :--- | :--- |
| Eloity recognised | `src/lib/vendor-verification.ts`, registration + profile copy |
| Phone private to anon | `drizzle/migrations/0022_timeline_tags_and_trust.sql`, `PUBLIC_VENDOR_COLUMNS` |
| Phone/WhatsApp labels removed | settings, workspace activation, contact page |
| 50/30/20 milestones | `0022`, `seed_booking_milestones`, `src/lib/payment-schedule.ts`, `PaymentSchedule` |
| Timeline tagged to vendors | `0022`, `plan_timeline_tag`, timeline page, `src/lib/call-sheet.ts` |

## Not implemented (roadmap)

- Automatic wedding plan + full blueprint on couple signup.
- Paid couple wedding pass, vendor Pro subscriptions, inquiry caps, portfolio photo caps.
- Real escrow: fund collection, holds, releases, PSP/bank settlement.
- Priority paid placement in search (the Pro sort and badge from `0026` ship; fine-grained ranking does not).
