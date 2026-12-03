# Vendor trust, verification and contact channels

Three product rules about vendor profiles landed together in migration `0022`:
Eloity joins the recognised social platforms, vendor phone numbers stop being public, and
there are no "working hours"/WhatsApp blocks on a profile. This is the record of what is
implemented and why.

## 1. Eloity joins the 40-second auto-approval

`src/lib/vendor-verification.ts` recognises Instagram, TikTok, Facebook, **Eloity**
(`eloity.com`, `www.eloity.com`) and any valid website domain. The host list is used by:

- the vendor and planner registration forms (`register.vendor.tsx`, `register.planner.tsx`),
- the vendor dashboard profile editor (`/vendor` → Profile),
- the `validateSocialLinks` helper that normalises each link before saving.

The 40-second window itself is unchanged and lives in the database: `vendors_start_verification`
sets `social_verified = true` and `auto_approval_at = now() + 40 seconds` when a pending
profile is saved with at least one link, `vendors_guard` allows the automated
`pending → approved` transition only after the window, and `approve_verified_vendor`
completes it. The database deliberately does not host-match (that would need a denylist and
network calls in a trigger); the client normalises and the UI copy names the accepted
platforms. Adding a platform is a one-line change in `KNOWN_SOCIAL_HOSTS` plus the copy in
those four places.

## 2. Phone numbers are booking-scoped, not public (and no working hours)

The concern is real: a public WhatsApp number invites a couple to take the conversation
off-platform, where there is no booking record, no payment schedule and no message history.

What changed:

- **The number left the `vendors` row.** Migration `0022` first removed it from the anon
  grant; migration `0023` moved it into `vendor_contacts` and dropped `vendors.phone`, so
  `select *` no longer returns it to anybody. Row-level security decides who gets the row:
  the vendor's owner, platform admins, and the couple or planner who has an actual booking
  with that vendor (`is_booking_participant` / `owns_plan` on one of that vendor's
  bookings). Saving a vendor is not enough.
- **Public queries only read public columns.** `PUBLIC_VENDOR_COLUMNS` in
  `src/lib/vendor-search.ts` mirrors the anon column grant, and both public queries
  (`useVendorSearch`, the vendor profile page) select that list explicitly.
- **The public profile shows no phone number.** It shows the vendor's social links,
  services, portfolio and reviews, and a note that numbers are shared only with confirmed
  bookings, with the official support email for platform questions.
- **Profile editors say the number is private** — "Not shown publicly; used for booking
  alerts only" in account settings, "Private — used for booking alerts, never listed
  publicly" in the workspace activation dialog, and the same line under the vendor social
  links form.
- **The owner edits the number on the Profile tab.** `/vendor?tab=profile` reads its own
  `vendor_contacts` row, saves an upsert back to it on submit, and tells the vendor who can
  see it. The field rejects anything that is not a plausible number (at least 7 digits,
  digits with an optional `+`, spaces, dashes or brackets) and a blank value clears it.
- **No working-hours field exists.** Vendor profiles never had one, and none was added;
  availability is expressed through `vendor_unavailability` (blackout dates) and the
  bookings calendar instead of a static opening-hours block.
- **The support line is not a WhatsApp line.** `src/lib/contact.ts` keeps the official
  email (`9jaweddingplanner@gmail.com`) and a placeholder hotline; the contact page label
  is "Support hotline", not "Hotline / WhatsApp", and its meta description no longer
  promises WhatsApp.

The call sheet and the printable package join `vendor_contacts(phone)`, so they print the
number only when the reader is entitled to it. A signed-in couple who merely saved a vendor
sees "No phone on file" in the package; the same plan printing a confirmed booking sees the
number. Admins read every row through the admin SELECT policy, and the admin vendor desk,
the planner desk and the CSV export all read through `vendorPhone()`
(`src/lib/vendor-contact.ts`), which also copes with Supabase returning the embed as an
array. The RFP mailbox reads `external_vendor_invites.vendor_phone`, which is a snapshot the
planner already has from the directory, not a platform vendor record. The in-app booking
chat remains the supported channel, and the UI says so.

## 3. No ads, clean records

Nothing on a vendor profile or dashboard is ad-funded, sponsored or promoted by payment:
search ranks by the filters (category, state, city, date, rating, verified, price tier) and
by name. The product model for paid tiers is written up separately in
[product-model-2026-12-02.md](product-model-2026-12-02.md); none of it is billing yet.

## Contact surfaces

| Surface | What is shown |
| :--- | :--- |
| `/contact` | Official email, support hotline placeholder, office, support hours, socials |
| Vendor public profile | Social links, services, portfolio, reviews, support email note |
| Booking | In-app chat (`booking_messages`), appointments, payment schedule |
| Vendor dashboard | Own phone in `vendor_contacts`, payout account in its own table |
| Admin vendor / planner desks | Phone from `vendor_contacts` (admin SELECT policy) |
| Call sheet & printable package | Phone only where the reader has a booking with that vendor |

## Verification

- `npx vitest run src/lib/vendor-verification.test.ts` — Eloity accepted, look-alike
  domains rejected, normalisation, 40-second deadline.
- `npx vitest run src/lib/vendor-contact.test.ts` — guarded embed, array shape, withheld row,
  direct owner/admin row.
- Migration probes (`0023`): a signed-out request sees no `vendor_contacts` rows; a booking
  participant sees the number for their vendor; an unrelated signed-in account sees none.
- `npm run build`, `npx tsc --noEmit`.
- Not checked: a browser click-through of the registration form and the vendor page.
