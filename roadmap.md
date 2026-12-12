# 9Ja Wedding Planner roadmap

## Phase 1 (done)
- [x] Brand design, public pages (Home, About, How It Works, Vendors, Contact, Login, Register)
- [x] Client & vendor registration, email verification + resend, login, Google, password reset
- [x] Roles (client / vendor / system_admin), vendor approval by admin
- [x] My Wedding Plans, create/edit plan, mark complete
- [x] Workspace: Overview, AI Wedding Plan (saved chats), Budget, Vendors + Saved, Bookings, Checklist/Timeline, Guests, Team, Download package
- [x] Vendor dashboard: profile + booking accept/decline/reschedule

## Phase 2 (done)
- [x] Private messaging with image attachments (per booking, live updates, seen receipts)
- [x] Appointments & vendor calendar
- [x] Notification centre
- [x] Vendor portfolio uploads & services by category
- [x] Reviews & ratings (after completed bookings)
- [x] External vendor directory + mailbox invitations
- [x] Daily edit allowance and AI usage limits

## Handover features (done)
- [x] Official contact details, support hours, hotline placeholder and contact form
- [x] Nigerian budget starter generated on plan creation (catering 30%, venue 15%, attire 15%, photography 12%, decor 10%, entertainment 8%, traditional 5%, emergency 5%)
- [x] Budget achievement checkboxes with achieved/paid progress
- [x] AI planner no longer reproduces budget tables; it points to the Budget tab
- [x] Vendor social link validation and 40-second automatic approval
- [x] Event Planner client wedding plans (planner_id + owns_plan access)
- [x] Handing a planner-created plan to the couple's own account (single-use handover link, both accounts keep full access)
- [x] Dual vendor search: platform directory vs external Nigerian directory
- [x] External mailbox drawer saving dispatch rows to external_vendor_invites
- [x] Direct chat launchers on every appointment card
- [x] Couple package export with achieved badges, vendor contacts and payment summary
- [x] Vendor client dossier export with couples, services, appointments and payment audit
- [x] Payment tracker cards on couple and vendor dashboards
- [x] Daily limit meters for plan edits and AI questions
- [x] Vitest coverage for budget maths, external invite rules and booking transitions

## Phase 3 (done, migration `0036`)
- [x] Payment and appointment reminders on a timer (`send_due_reminders()` + `/api/public/cron`)
- [x] Download my data and close my account (Nigeria Data Protection Act)
- [x] Server-side rate limits on lifecycle email, the AI planner and invitation previews
- [x] Free-tier caps enforced: 3 unanswered requests and 15 portfolio images
- [x] Error reports plus the `/admin/emails` delivery desk
- [x] Installable app and phone alerts (Web Push, VAPID, service worker)
- [x] Paystack checkout reconciliation against the tier ledger
- [x] Deep links and a support reply address in every lifecycle email
- [x] Upload quotas on the private buckets
- [x] Server-side vendor link checking

## Known gaps / next
- [ ] Email delivery for external mailbox dispatches (records are stored and logged, nothing is emailed yet)
- [x] Server-side social link verification (links are fetched and the result is stored)
- [ ] Real hotline / WhatsApp number and office address
- [ ] Admin review queue for external directory listings
