# Implementation summary — 1–3 December 2026

Merged record of the build carried out from 1 to 3 December 2026. It replaces
`implementation-summary-2026-12-01.md`, whose content is carried over unchanged below this
point so one document covers the whole stretch. Everything described here is merged on
`main` and applied to the live project (`cgrobpzgtoztiwgjcacy`).

## At a glance — 3 December

| Area | What shipped | Doc |
| :--- | :--- | :--- |
| Company pages as content | About, How It Works and Contact seeded into `content_pages` / `content_sections` (`0024`) and rendered from those rows | [content-and-legal.md](content-and-legal.md) |
| Page head from content | `/legal/$slug` titles itself from the page title and describes itself with its summary; `/` uses the hero heading and body | [content-and-legal.md](content-and-legal.md) |
| Vendor phone field | The owner reads and upserts their own `vendor_contacts` row on the vendor Profile tab | [vendor-trust-and-contact.md](vendor-trust-and-contact.md) |
| Header navigation | Pages with `nav_location = 'header'` render in the site header and navigate client-side | [content-and-legal.md](content-and-legal.md) |
| Generic content route | Any other published page renders at `/<slug>` through a catch-all route; unknown, draft and legal slugs 404 | [content-and-legal.md](content-and-legal.md) |
| Reserved slugs | A page whose slug is an app route is published at `/p/<slug>` and the editor warns; a failed query is an error, not a 404 | [content-and-legal.md](content-and-legal.md) |
| Two roles | Registration is Couple or Vendor & Planner; planners choose `Event Planner` inside the vendor form and `/register/planner` redirects there | [roles-governance-and-tiers.md](roles-governance-and-tiers.md) |
| Vendor governance | `suspended` / `blacklisted` statuses with a required reason, admin actions, and no new booking requests for those vendors (`0025`) | [roles-governance-and-tiers.md](roles-governance-and-tiers.md) |
| Paid tiers | `user_entitlements`, Couple Wedding Pass and Vendor Pro, with the edit/AI caps lifted, a 20-image portfolio and a Pro search boost (`0026`) | [roles-governance-and-tiers.md](roles-governance-and-tiers.md) |
| Deployment | The repository was made public, lifting Vercel's commit-author block; `8055b4a` built and was promoted | this page |

## Commits — 3 December

| Commit | Subject |
| :--- | :--- |
| `776ccb5` | Seed About, How It Works and Contact as editable content pages. |
| `34f47e0` | Build the legal and landing page head from their seeded content. |
| `2e05c0c` | Let vendors edit their phone and put header-nav pages in the site header. |
| `8055b4a` | Route header-nav pages through the router instead of reloading the app. |
| `7021270` | Give a page created in the admin editor a route to render at. |
| `9407469` | Unify sign-up into two roles, warn about reserved content slugs, govern vendor status, and add paid tiers. |

## 15. About, How It Works and Contact are content too (`0024`)

`0023` made the landing page and the legal copy editable but left three public pages as
hard-coded JSX. `0024_company_pages_content.sql` seeds them the same way, in the `Company`
group with `nav_location = 'none'` — their header links are the built-in route links, so
listing them again in the header or footer would duplicate them.

| Page | URL | Sections |
| :--- | :--- | :--- |
| About | `/about` | `intro` (hero: eyebrow, title, intro line) and `story` (three paragraphs) |
| How It Works | `/how-it-works` | `intro` (hero), `steps` (features: the four numbered cards) and `cta` (PLAN MY WEDDING → `/register/couple`) |
| Contact | `/contact` | `intro` (hero) and `channels` (cards: label, value, note, optional link) |

Both inserts are `ON CONFLICT … DO NOTHING`, so re-running the migration never overwrites an
admin edit. Each route renders its `intro` section through `PageTitle` and the remaining
sections in the layout that page always had: centred paragraphs on About, the two-column
numbered grid on How It Works, the contact tiles on Contact. The copy is repeated in the
route as a fallback, because the header links to these pages permanently — a deleted or
unpublished row must not 404 or blank them. The contact form, the social pills and the
`mailto:` hand-off stay in `src/routes/contact.tsx`; they are behaviour, not copy. Social
links stay in `src/lib/contact.ts` because the footer renders the same list.

## 16. Page titles and descriptions come from the content

`/legal/$slug` used one static title ("Policy — 9Ja Wedding Planner") for every policy, and
the landing page used a hard-coded title and description. Both now read the rows:

- `contentPageQuery(slug)` is the single page query; `useContentPage` wraps it, and each
  route gained a `loader` that primes that same cache entry before the head is built. That
  is what makes the server-rendered `<head>` carry the real copy instead of the fallback.
- `contentMeta(page, sections, fallbackDescription)` returns the title and description: a
  page with a hero (the landing page) uses the hero heading and body, a page without one
  (the legal pages) uses its own title and summary. A trailing full stop is trimmed and
  " — 9Ja Wedding Planner" is appended once.
- `og:title` / `og:description` mirror the same values, so a share preview matches the tab.
- If the query fails, the loader returns `null` rather than throwing: the page still renders
  and the route keeps its static fallback meta instead of showing the error boundary.

Observed in the server-rendered HTML: `/legal/privacy-policy` → *Privacy Policy — 9Ja
Wedding Planner* with its seeded summary; `/legal/payment-and-refund-policy` → *Payment &
Refund Policy — 9Ja Wedding Planner*; `/` → *Plan Your Nigerian Wedding Smarter — 9Ja
Wedding Planner* with the hero body. The `/legal` hub, `/about`, `/how-it-works` and
`/contact` keep their static heads.

## 17. The vendor edits their own phone

The number left the `vendors` row in `0023`, but the only way to set it was at signup or
workspace activation. The vendor Profile tab (`/vendor?tab=profile`) now reads the owner's
own row (`my-vendor-contact`) into a **Phone number** field and upserts
`{ vendor_id, phone }` on save, invalidating the query afterwards.

- The field says who can see it: "Private — only you, platform admins, and a couple or
  planner with a booking with you can see it."
- `isPlausiblePhone()` in `src/lib/vendor-contact.ts` accepts a blank (to clear the number),
  digits with an optional `+`, spaces, dashes or brackets, and requires at least 7 digits.
- No migration was needed: `0023` already grants the owner INSERT, UPDATE and DELETE on
  their own `vendor_contacts` row, and `vendors_guard` does not see this table.
- A failed contact write reports "Profile saved, but the phone number was not: …" instead of
  silently losing the number behind a success toast.

## 18. Pages promoted to the header

`headerNavPages(pages, takenPaths)` returns the published pages with
`nav_location = 'header'`, mapped through `contentPath()`, minus any path the built-in links
already cover. `SiteHeader` renders them after `Home / About / How It Works / Vendors /
Contact` in both the desktop and the mobile menu, so setting a page to "header" in the admin
editor puts it in the header rather than only the footer list.

The first version rendered them as plain anchors, which reloaded the whole app; `8055b4a`
replaced that with `HeaderPageLink`, which uses the typed `Link` for the routes that exist
(`/`, `/about`, `/how-it-works`, `/contact`, `/legal/$slug`) and falls back to an anchor
only for a page whose route does not exist yet. Active styling is computed from the current
pathname so the active page gets one text colour instead of two conflicting Tailwind
classes. `/admin/content` — now **Pages & content** — also prints each page's real public
URL via `contentPath()` instead of always showing `/legal/<slug>`.

## 19. Deployment: the Vercel block and the public repository

Five production deployments had been sitting in `BLOCKED` since `4801006`. They were not
build failures: Vercel refused to create them with *"The deployment was blocked because the
commit author doesn't have permission to create deployments for this project"*
(`seatBlock.blockCode: TEAM_ACCESS_REQUIRED`, `gitUserId` for `codebuff-team`). On the Hobby
plan, a private repository owned by a GitHub organisation can only be deployed by the team
owner, so commits authored by the Codebuff bot never started a build.

Making the repository public removed that check. `dpl_3DCbFxg3T2vG64ZjvG3tP99SL7ZB` — commit
`8055b4a` — built in ~17 s, is `READY`, `PROMOTED`, and holds the production alias
`9jaweddingplanner.vercel.app`; its git metadata records `githubRepoVisibility: "public"`.
The blocked commits (`4801006`, `38cd672`, `776ccb5`, `34f47e0`, `2e05c0c`) are all
ancestors of `8055b4a`, so they were **not** redeployed individually: replaying them would
walk production backwards. An unauthenticated request to the deployment URL currently
answers `302` to `vercel.com/sso-api`, i.e. Vercel Deployment Protection is on for this
project.

## 20. Every content page has a route

A page created in the admin editor appeared in the header or footer but had nowhere to go:
unless its slug was `about`, `how-it-works`, `contact` or a legal page, the link landed on
the 404. `src/routes/$slug.tsx` closes that gap with one renderer for any page whose public
URL is its own slug.

- The loader primes `contentPageQuery(slug)` — so the head is still built from the rows — and
  throws `notFound()` when `rendersAtSlug(page, slug)` is false, which shows the site's 404
  instead of a blank page.
- `rendersAtSlug()` in `src/lib/content.ts` accepts a page only when it is published, its slug
  equals the URL segment, and `contentPath(page)` is that same `/<slug>` path. Legal pages
  therefore stay at `/legal/<slug>` only and the landing page stays at `/`; a legal slug
  typed bare 404s rather than answering at a second URL.
- The generic layout renders the page's `hero` as the title block (falling back to the page
  title and summary), `text` sections as prose, `features`/`cards` as a card grid and `cta`
  as the emerald band. There is no per-page layout beyond that, and the seeded Company
  routes keep theirs because TanStack ranks the static `/about` above `/$slug`.
- `HeaderPageLink` now sends every header page through the router (the typed `Link` for `/`,
  `/about`, `/how-it-works`, `/contact` and `/legal/$slug`, and `Link to="/$slug"` for
  anything else), so a promoted page no longer reloads the whole app.

Observed on the dev server against the server-rendered HTML: a temporary published page
(`generic-route-check`, hero section, no route of its own) answered `200` at
`/generic-route-check` with `<h1>Rendered from the admin editor</h1>`,
`<title>Rendered from the admin editor — 9Ja Wedding Planner</title>` and the hero body as
its meta description. `/no-such-page` and `/privacy-policy` both answered `404`, while
`/about` and `/legal/privacy-policy` still answered `200`. The temporary page was deleted
afterwards; the live tables are back to 10 pages and 42 sections with no leftover row.

## 21. Two roles, reserved slugs, governance and paid tiers

Four changes landed together; each has its own document, summarised here.

**Reserved content slugs.** A page created with a slug the app already serves (`vendors`,
`plans`, `login`…) linked to the built-in screen and never rendered, and a content query that
*failed* was turned into a 404 for a page that exists. `RESERVED_SLUGS` + `slugHint()` in
`src/lib/content.ts` name those URLs, `contentPath()` publishes such a page at `/p/<slug>`,
and the new `src/routes/p.$slug.tsx` renders it there (`rendersAtPrefixedSlug()`), so no page
fights a built-in route for its URL. The admin editor shows the URL a page will get while the
slug is typed and repeats the warning on an existing colliding page. Both content routes now
throw `notFound()` only for a genuinely missing, unpublished or differently-pathed row; a
failed query reaches the route's `ContentPageError` panel, which offers “Try again”. The
renderer moved to `src/components/content-page-view.tsx` so both routes share it.

**Two roles.** `ROLE_OPTIONS` is now Couple (Client) and Wedding Vendor & Planner. The vendor
form takes `?category=` and, when `Event Planner` is chosen, reveals the planner credentials
(`cac_number`, `years_experience`, `planning_packages`) and sends `account_type: 'planner'`.
`/register/planner` is a redirect to `/register/vendor?category=Event+Planner`. The homepage
hero has two buttons and the fallback join cards are two.

**Vendor governance (`0025`).** `suspended` (temporary) and `blacklisted` (permanent) join
the statuses, with a required `status_reason` and a trigger-set `status_updated_at`. Only
`system_admin` may set them. Public search still matches `approved` only, so those vendors
disappear at once, and `bookings_vendor_accepting` plus the `bookings_guard` re-open check
refuse *new* booking requests while existing bookings stay workable. The admin desk gained the
filter pills and the suspend/blacklist/reinstate actions (reason prompt, and a confirmation
for blacklisting); the vendor studio shows the reason, the date and the support email.

**Paid tiers (`0026`).** `user_entitlements` records payments (owner + admin SELECT only, no
client writes). `has_active_entitlement()` / `has_vendor_pro()` decide every privilege:
the Couple Wedding Pass lifts the 10-edits and 30-AI-question daily caps, Vendor Pro raises a
portfolio post to 20 images (`portfolio_images_limit`) and puts the vendor first in search via
`pro_vendor_ids()` (ids only, granted to `anon`). `PricingPanel` shows both tiers with the
exact price on `/plans` and in the vendor Payments tab; because there is no card gateway the
button is the transfer instructions, and an administrator records the reference. The usage
meters say “Unlimited” for pass holders instead of counting to a cap that no longer applies.

**Paid-tier desk (`0027`).** `/admin/entitlements` turns a transfer into a live tier. The
entitlements table still has no client write policy: the desk calls four definer functions
gated on `system_admin` — `admin_find_accounts` (searches the `auth.users` email and the
profile name, returning id, email, name and active tiers), `admin_grant_entitlement` (records
one payment: tier, amount, reference, optional term), `admin_extend_entitlement` (extends one
row from the later of its expiry and today) and `admin_revoke_entitlement` (sets `cancelled`,
keeping the payment in the ledger). The screen shows the account's ledger with extend/revoke
actions and the last 25 records platform-wide. After a write it reloads the account's ledger and
the search result before re-enabling the buttons, and the selected account's active-tier pills
are computed from those ledger rows, so grant/extend/revoke update the pills in place. It also
invalidates the Pro-id cache.

**Who moved the money (`0028`).** A payment row recorded the amount, reference and dates but
not the administrator behind it. Each write now stamps the actor: `recorded_by` /
`recorded_by_email` on grant, `extended_by` / `extended_by_email` / `extended_at` on extend and
`revoked_by` / `revoked_by_email` / `revoked_at` on revoke, all filled from `auth.uid()` inside
the `system_admin`-gated functions, with the email snapshotted from `auth.users` at write time
so a later address change cannot rewrite history. The desk prints the trail under every ledger
row and in the recent list; rows recorded before `0028` read "Recorder not recorded" because
there is no honest way to recover who took them.

**Pro is visible on the vendor desks.** `/admin/vendors` and `/admin/planners` now show the live
Pro tier and its paid-until date on each row (`useVendorProTiers()` / `proTierFor()` in
`src/lib/pro-vendors.ts`, reading `user_entitlements` under the admin SELECT policy, plus the
shared `ProPill`), so an admin can see who is paying and which approved vendors are being
boosted; a paid vendor that is not approved carries the note "paid, not in search until
approved". The paid-tier desk invalidates that query after a write, so a new grant shows up on
the next visit to either desk.

**Pro lookup is cached.** `useVendorSearch` used to call `pro_vendor_ids()` inside every
search; it now reads the shared `PRO_VENDOR_QUERY_KEY` query in `src/lib/pro-vendors.ts`
(five-minute stale window), so changing a filter or typing a keyword no longer asks the
database who is Pro.

**Decline path fixed.** The overview's quick decline wrote `decline_reason` only, which
`vendors_guard` (`0025`) now rejects because every `declined` / `suspended` / `blacklisted`
transition needs a non-empty `status_reason`. It writes both columns; the vendor desk already
did, and no other client path changes a vendor's status.

The `0025` and `0026` migrations were applied to the live project. Sent in parallel they
collide on the same migration timestamp (`schema_migrations_pkey`), so they must be applied one
at a time; `0027` through `0032` were applied one at a time too.

## 22. Hero CTA, admin money, admin team and vendor outreach (`0027`–`0029`)

**Hero CTA.** The secondary hero button used `variant="outline"`, whose solid `bg-background`
combined with `text-primary-foreground` to render white on white over the emerald gradient. It
now uses the translucent `ivory` variant with `border-primary-foreground/40`, so the border and
text are legible. The pair is “Plan My Wedding” (`/register/couple`, still editable as content)
and “Join as a Vendor” (`/register/vendor`).

**Money has a name (`0028`).** Every grant, extension and revocation stamps the acting
administrator (`recorded_by` / `extended_by` / `revoked_by`, with email snapshots and
timestamps) from `auth.uid()` inside the `system_admin`-gated functions, and the ledger prints
the trail. Rows written before `0028` read “Recorder not recorded”.

**Pro is visible to admins.** `/admin/vendors` and `/admin/planners` read the live Pro rows and
show the tier and paid-until date, marking a paid vendor that is not approved as “paid, not in
search until approved” — the difference between paying and being boosted.

**Administrators without migrations (`0029`).** `user_roles.granted_at` plus
`admin_list_admins`, `admin_grant_admin_role(_email)` and `admin_revoke_admin_role(_user_id)`
let `/admin/admins` promote an existing account by email and revoke access. The functions are
definer, gated on `system_admin`, and refuse self-revocation; `user_roles` keeps its owner-read
policy only. `0030` then adds `granted_before_tracking`, backfilled for every admin row that
existed when it ran, because those rows only carry the `0029` migration timestamp: the desk shows
a **Before tracking** pill and “exact date not recorded” instead of a grant date it cannot prove.

**Vendor outreach (`0029`).** The mailbox can now deliver the RFP itself. Email goes through
Resend and SMS through Termii's DND route from two server functions
(`src/lib/outreach.functions.ts`); the subject, body and SMS are stored in `platform_settings`
and edited at `/admin/communications`, with live `{{placeholder}}` previews and an SMS segment
count. Every attempt is written to `client_outreach_logs` by `log_outreach()`, and
`outreach_quota()` counts only `sent` rows since Lagos midnight against
`max_external_emails_per_day` (5) and `max_external_sms_per_day` (10). A missing Resend/Termii
key is not an error: the functions return `configured: false` and the drawer keeps the one-tap
WhatsApp and SMS fallback, so an unfunded gateway never loses a lead. See
[outreach-and-communications.md](outreach-and-communications.md).

**Card actions.** The external card still opens the mailbox rather than firing a message
directly: the deal link only exists after the brief is saved, so both the email and the WhatsApp
message need that step first. The mailbox itself carries the email button plus the WhatsApp and
SMS one-tap actions, and attempts the Termii SMS/WhatsApp alert automatically on save.

## 23. Social channels and Eloity branding (`0031`)

The header, contact page and footer used a hard-coded `SOCIAL_LINKS` array. `0031` seeds one
`platform_settings` row per network under `group_name = 'Social'` — `social.eloity`,
`social.instagram`, `social.tiktok`, `social.facebook`, `social.x`, `social.youtube` — plus a
`social.<network>.enabled` boolean, all `ON CONFLICT DO NOTHING` so admin edits survive a replay.
Eloity is seeded alongside Instagram, TikTok and Facebook with the platform profile, and X and
YouTube start blank so they are omitted until a profile exists.

`/admin/content` gained a **Social channels** card: a branded row per network, a URL field that
validates inline, a Save button and a Shown/Hidden toggle that keeps the URL so a channel can
come back. It upserts both keys and invalidates `platform-settings`, so the header, contact page
and footer update immediately; the raw JSON list below it now hides the `social.*` keys.

`src/lib/contact.ts` owns the resolution: `getPlatformSocials(values)` normalises each URL
(bare domains accepted, `http(s)` only), drops blank or switched-off channels, and uses built-in
fallbacks only while the settings are still loading, so a deliberately blank row is respected.
`src/components/social-brand.tsx` renders a `BrandPill` with `BrandIcon`; Lucide has no Eloity
icon, so `EloityMark` renders the brand's real app icon from `src/assets/eloity-mark.jpg`
(512×512, saved into the project rather than hotlinked). Every brand mark renders at the same
20px (`ICON_SIZE`), so the detailed logo stays legible and still lines up with the Lucide
icons; pills use 13px labels with tighter padding to keep the wider icons balanced.

Vendor links are branded too: `detectSocialBrand()` in `src/lib/vendor-verification.ts` maps a
link to Eloity, Instagram, TikTok, Facebook, X, YouTube or the plain website domain (with the
same tailwind tone), and the public storefront prints those pills instead of underline URLs.
Registration and the vendor Profile tab now lead with Eloity in their placeholder and helper
copy, alongside the existing 40-second verification sentence.

## 24. Administrator invitations (`0032`)

`admin_grant_admin_role` could only promote an account that already existed, so a new moderator
had to sign up as a couple or vendor first. `0032` adds `admin_invitations`: a pending row with
a 32-character `adm_…` token, a 7-day expiry and the inviter's id. RLS is on with **no policies**,
so the table is unreachable from the browser at all; every path is a definer function gated on
`has_role(auth.uid(), 'system_admin')`.

When the desk's email lookup finds no account, the grant call fails with "No account uses the
email" and the form offers an invitation instead. `admin_create_invitation` refuses an existing
account (promote it), cancels any previous pending row for that address so only one link is live,
and returns the token. The desk immediately calls `sendAdminInviteEmail`, which takes the
invitation **id** and reads recipient, token and expiry back through `admin_invitation_email` —
the Resend key can never be pointed at an arbitrary address. Without `RESEND_API_KEY` the row
still exists and the function returns `configured: false` with the setup link, so the desk can
copy it for WhatsApp or Slack.

The public page is `/admin-invite/$token`. `get_admin_invitation_preview` returns the invited
address and inviter name (never ids) or a plain reason the link is dead. A signed-out visitor
with a matching email sets a name and password through `supabase.auth.signUp`; if the project
requires email confirmation, the account is created but the claim waits until the same link is
opened while signed in. `accept_admin_invitation(_token)` derives the account from `auth.uid()`
— it deliberately does **not** accept a client-supplied user id — requires `auth.users.email` to
equal the invited address, marks the row accepted, inserts `system_admin` with
`granted_before_tracking = false` and sets `profiles.default_workspace = 'admin'`. The page then
full-loads `/admin`, so `useAuth` sees the new role before the guard runs.

The desk gained a **Pending invitations** section: expiry countdown, inviter, Resend email,
Copy link and Revoke, with accepted/revoked rows kept as the audit trail. `landingPath()` now
returns `/admin` for a stored `admin` workspace, but only while the account holds `system_admin`;
`0032` widens the `profiles_default_workspace_check` constraint to `couple | vendor | admin`
(`admin` is written only by the acceptance function).

## 25. The admin desk asks whether an account exists (`0033`)

The invitation flow worked, but the desk decided to offer it by matching the English text of the
exception `admin_grant_admin_role` raised — `/No account uses the email/i`. Rewording that
message, or translating it, would have silently switched the offer off and left an admin staring
at a raw error. `admin_account_lookup(_email)` answers the question directly: a definer,
`system_admin`-gated function returning `{ ok, email, exists, is_admin }`.

The desk now calls it before writing anything and branches three ways — no account → offer the
single-use invitation, already an administrator → say so, otherwise promote. The browser still
never reads `auth.users`; `readAccountLookup()` in `src/lib/admin-invitations.ts` parses the
payload and is unit-tested, and any other failure surfaces as the database's own message.

**The accept path was proved end to end in a rolled-back SQL transaction.** With a real
`system_admin` JWT the probe created an invitation for `accept-probe@example.com`, inserted a
temporary `auth.users` row for that address (`3809173a…`), read the public preview anonymously
(`ok: true`, invited address returned), then claimed the invitation as that account:
`accept_ok=true`, `has_role=true`, `profiles.default_workspace = 'admin'`, the row
`status = 'accepted'` with `accepted_by` equal to the temp user, and a second claim refused with
*"This invitation has already been used"*. The transaction was rolled back: `probe_users 0`,
`admins 2`, `payment_intents 0`, `email_outbox 0`. The one remaining invitation row is the real
pending one created from the desk at 07:31, not a test left behind.

## 26. Card checkout through Paystack (`0034`)

A paid tier could only be activated by an administrator recording a bank transfer. `0034` adds
the self-serve path without ever letting the browser grant itself a tier.

| Step | Where | What happens |
| :--- | :--- | :--- |
| Start | `create_payment_intent(tier)` | The amount comes from `tier_price_kobo()`, never the request; a new `9ja_…` reference is created and the previous pending intent for that tier is abandoned |
| Gateway | `startPaystackCheckout` (server fn) | Calls Paystack `/transaction/initialize` with `PAYSTACK_SECRET_KEY`, then stores the hosted URL via `attach_payment_intent_link` |
| Return | `/plans?payment=<reference>` | `PaystackReturn` polls `payment_intent_status` and refreshes the entitlements when the webhook settles it |
| Settle | `/api/public/paystack-webhook` | Verifies Paystack's `x-paystack-signature` (HMAC SHA-512 over the raw body), then calls `settle_payment_intent()` with the service-role key |

`payment_intents` is owner-read only — RLS on with a SELECT policy for the owner and one for
admins, and no client write policy of any kind. `settle_payment_intent()` is revoked from `anon`
and `authenticated` and granted to `service_role` alone: the account that paid cannot mark its
own payment paid, and a short payment is marked `failed` instead of granted. Settlement is
idempotent (Paystack retries), and a renewal while the tier is still live starts from the
existing expiry instead of discarding the days already paid for. The entitlement row carries
`recorded_by_email = 'Paystack (card checkout)'` so the ledger still names who moved the money.

The panel now offers **Pay with card** (monthly or annual for vendors) next to the transfer
route, which never disappears: without `PAYSTACK_SECRET_KEY` the checkout returns
`configured: false` with the reference to quote, exactly like Resend and Termii.

## 27. Lifecycle email, not just in-app rows (`0035`)

Booking requests, accepts and declines, appointment changes and chat messages already became
`notifications` rows, which only exist while the other side is looking at the app. `email_outbox`
records every alert actually sent — recipient, booking, kind, subject, body, link, provider,
status and error — with `dedupe_key` unique per (event, recipient).

The sender is the account that caused the event (`sendLifecycleEmail`), so no cron reads other
people's data: the recipient list comes from `booking_participant_contacts()` (the hired vendor,
the requester, the plan owner, the linked couple account and the lead planner), the actor is
always removed, and `log_lifecycle_email()` refuses a caller who is not part of the booking.
`finish_lifecycle_email()` closes the row as `sent`, `failed` or `skipped`. A missing
`RESEND_API_KEY` records `skipped`, so the ledger never claims an email that was not sent.

Wired at four points: requesting a booking, the vendor accepting or declining (with the note),
scheduling an appointment, and sending a booking message. Subjects and bodies live in
`src/lib/lifecycle-email.ts` (pure, tested), every one carries the in-app link and the "money
moves directly between you" line, and the HTML escapes a vendor note or chat message so it cannot
inject markup.

Chat is the one event that can happen every few seconds, so it is throttled while booking and
appointment alerts are not. Before mailing a `message` alert the sender counts the recipient's
unread messages in that booking (including the one just sent, which is unread by definition) and
delivers an email only when that count is one — the first message they have missed. Anything sent
while an earlier message is still unread stays in the app, so the other side gets **one alert per
unread batch** instead of one per line, and a busy conversation cannot drain the Resend quota. The
rule is `shouldAlertChat()` in `src/lib/lifecycle-email.ts`; a throttled attempt writes no
`email_outbox` row and returns "no email sent — they already have an unread message alert".

## 28. The AI planner streams (`/api/ai/chat`)

`chatWithPlanner` awaited the entire completion and returned one payload, so a full Nigerian
wedding plan sat on a spinner and then appeared at once. The planner is now a real server route:
`streamText` over the Responses surface, forwarded as server-sent events (`{delta}` per token,
`{conversationId}` first, `{done}` at the end), with the finished assistant message written to
`ai_messages` when the stream closes. The page renders the answer as it grows.

Authentication is the caller's Supabase access token, verified with `getClaims()`, and every read
and write runs on that token — RLS still decides which plan the account may talk about. The
prompt, the model id and the plan-context string moved to `src/lib/ai.ts`; the model is
`openai/gpt-6.1-sol` on the gateway standard, overridable with `AI_MODEL` without editing the
prompt. Failures arrive as an `{error}` event with the same friendly wording as before.

## Verification performed — 4 December

- `npm run build` → 0 (the route tree now contains `/api/ai/chat` and
  `/api/public/paystack-webhook`), `npx tsc --noEmit` → 0,
  `npx vitest run` → **171/171 across 18 files** (24 new: Paystack tier/pricing/status/webhook
  outcome, lifecycle recipients/subjects/escaping/truncation, `readAccountLookup`),
  `npx drizzle-kit check` → clean with **35 migrations**.
- `0033`, `0034` and `0035` were applied to the live project one at a time (parallel application
  collides on the migration timestamp, as before). Read-back: all nine new functions exist,
  `payment_intents` and `email_outbox` have RLS enabled, and the new tables are empty
  (`intents 0`, `outbox_rows 0`).
- **The invitation accept path was run for real, inside a transaction that was rolled back.** See
  section 25: a temporary `auth.users` row claimed a real invitation, got `system_admin` and the
  `admin` landing workspace, and a second claim was refused. Afterwards `probe_users 0`,
  `admins 2` — no test user and no test invitation were left behind.

## Not checked — 4 December

- **No card payment was made.** `PAYSTACK_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are not set
  on this deployment, so the checkout was exercised only through the code path and the unit
  tests; the hosted page, the webhook delivery and the entitlement it creates were not seen.
- **No lifecycle email was delivered.** `RESEND_API_KEY` is still unset, so the sender records a
  `skipped` row; the outbox written by a real booking request, accept, appointment or message was
  not observed.
- **The AI stream was not watched.** `LOVABLE_API_KEY` is not available here, so the planner's
  `{delta}` frames and the incremental rendering were verified by building the route, not by
  sending a message. Whether the gateway accepts `openai/gpt-6.1-sol` is unconfirmed — if it
  rejects the id, set `AI_MODEL` to the model the gateway lists.
- **Nothing was clicked in a browser**: `/admin/admins` with the new lookup, the pricing panel's
  card button, the payment return card and the streaming answer were all reviewed in code and by
  type/build only.
- **`/plans?payment=` is only read on mount**; a buyer who lands on another route will not see the
  return card, though the entitlement still activates through the webhook.

## Migrations and types

| Migration | Purpose | Live |
| :--- | :--- | :--- |
| `0024_company_pages_content.sql` | seed the three `Company` pages and their seven sections (idempotent) | applied |
| `0025_vendor_governance.sql` | five vendor statuses, `status_reason`/`status_updated_at`, reason-enforcing `vendors_guard`, `bookings_vendor_accepting` | applied |
| `0026_monetisation_entitlements.sql` | `user_entitlements` + RLS, `has_active_entitlement`/`has_vendor_pro`, limit bypasses, 20-image Pro portfolio, `pro_vendor_ids()` | applied |
| `0027_admin_entitlements.sql` | `admin_find_accounts`, `admin_grant_entitlement`, `admin_extend_entitlement`, `admin_revoke_entitlement` (all `system_admin`-only) | applied |
| `0028_entitlement_audit.sql` | acting-admin columns on `user_entitlements` (recorder, extender, revoker with email snapshots and timestamps) and the three write functions restamped | applied |
| `0029_admin_outreach.sql` | `user_roles.granted_at`, admin role functions, `client_outreach_logs` + caps + `outreach_quota`/`log_outreach`, seeded RFP templates | applied |
| `0030_admin_grant_tracking.sql` | `user_roles.granted_before_tracking`, backfilled for pre-tracking admin grants, `admin_list_admins` returning the flag | applied |
| `0031_platform_social_settings.sql` | `social.*` URLs and show/hide flags under `group_name = 'Social'` | applied |
| `0032_admin_invitations.sql` | `admin_invitations`, create/list/revoke/email/preview/accept definer functions, `admin` landing workspace | applied |
| `0033_admin_account_lookup.sql` | `admin_account_lookup(_email)` — explicit `exists` / `is_admin` for the admin desk | applied |
| `0034_paystack_checkout.sql` | `payment_intents` + owner read, `tier_price_kobo`, create/attach/status functions, service-role-only `settle_payment_intent` | applied |
| `0035_lifecycle_emails.sql` | `email_outbox`, `booking_participant_contacts`, `log_lifecycle_email`, `finish_lifecycle_email` | applied |

`src/integrations/supabase/types.ts` gained `user_entitlements` (Row/Insert/Update), the two
new `vendors` columns and the three new functions; the tables for `0023` were already there.
Snapshot `meta/0024_snapshot.json` chains onto `0023`, and `meta/0025_snapshot.json` /
`meta/0026_snapshot.json` onto `0024`, with `meta/0027_snapshot.json` and
`meta/0028_snapshot.json` chaining on in order; `npx drizzle-kit check` stays clean.

## Verification performed — 3 December

- `npm run build` → 0 and `npx tsc --noEmit` → 0 after every change, build first because it
  regenerates `src/routeTree.gen.ts`.
- `npx vitest run src/lib/content.test.ts src/lib/vendor-contact.test.ts` → 23/23:
  `contentPath` (legal / landing / company), `contentMeta` (own title+summary, hero
  preference with full-stop trimming, disabled hero → fallback), `headerNavPages` (order,
  path, dedupe against taken paths, draft excluded), `rendersAtSlug` (company and
  admin-created pages accepted; legal, landing, draft and mismatched slug refused) and
  `isPlausiblePhone`.
- `npx drizzle-kit check` → clean with 24 migrations.
- Live seed read-back: 3 `Company` pages with 2 / 3 / 2 sections in the expected kinds; 10
  pages and 42 sections in total (7 legal + 1 landing + 3 company pages; 35 + 7 sections).
- Server-rendered heads read with `curl` (see section 16); `/`, `/about`,
  `/how-it-works`, `/contact`, `/legal` and `/legal/privacy-policy` all returned 200 on the
  local dev server.
- Generic route (section 20): a temporary published page rendered `200` at its slug with its
  own title, description and heading; `/no-such-page` and `/privacy-policy` returned `404`.
  The temporary page and its section were deleted and the live counts re-read (10 / 42).
- Section 21: `npx vitest run src/lib/content.test.ts src/lib/entitlements.test.ts
  src/lib/vendor-contact.test.ts` → 36/36 (reserved-slug paths, `rendersAtPrefixedSlug`,
  `slugHint`, active/expired/cancelled entitlements, either Pro cadence, portfolio limits).
- Section 21, live schema read-back after applying `0025` and `0026`: `user_entitlements`
  exists with RLS on, the five new functions and both triggers exist, `vendors_status_check`
  lists the five statuses, `portfolio_posts_check` is 1–20, and `pro_vendor_ids()` returns an
  empty set (nobody has a tier yet, so no vendor is boosted).
- Section 21, reserved-slug probe: a temporary published page with the slug `vendors`
  answered `200` at `/p/vendors` with its own `<title>`, `/vendors` kept the built-in vendor
  directory (`200`), `/p/about` answered `404` and `/about` `200`; the page was deleted and
  `/p/vendors` then answered `404`. Live counts back to 10 pages / 42 sections.
- Section 21, registration probes: `/register` → 200, `/register/planner` → 307 to
  `/register/vendor?category=Event+Planner`, that URL → 200.
- Section 22: `npm run build` → 0, `npx tsc --noEmit` → 0, `npx vitest run` → 116/116,
  `npx drizzle-kit check` → clean with 27 migrations (28 with `0028`, 29 with `0029`, 30 with
  `0030`, 31 with `0031`).
- Section 23: `npm run build` → 0, `npx tsc --noEmit` → 0, `npx vitest run` → 136/136 (8 new
  social tests: URL normalisation, blank/disabled omission, loading fallbacks, brand detection),
  `npx drizzle-kit check` clean with 31 migrations. Live read-back: all 12 `Social` rows with the
  seeded URLs, the blank X/YouTube URLs and their `enabled` flags.
- Section 24: `npm run build` → 0, `npx tsc --noEmit` → 0, `npx vitest run` → 147/147 (11 new
  invitation tests: token shape, setup URL, preview parsing, masking, expiry labels, template
  rendering), `npx drizzle-kit check` clean with 32 migrations. Rolled-back SQL test with admin
  claims: create → list showed the pending row → anonymous preview returned the address →
  accepting as a mismatched account was refused with "This invitation is for …" → revoke made
  the preview say revoked. The transaction was rolled back (`admin_invitations` 0 rows, admins
  still 2), and the live catalog showed all six functions, RLS on and the widened workspace check.
- Section 22, grant tracking (`0030`): both live `system_admin` rows came back flagged
  `granted_before_tracking = true`; in a rolled-back transaction a fresh grant to a client was
  `false` while re-granting an existing pre-tracking admin left theirs `true`.
- Section 22 outreach (`0029`): `npm run build` → 0, `npx tsc --noEmit` → 0,
  `npx vitest run` → 128/128 (12 new template tests), `npx drizzle-kit check` → clean with 29
  migrations. Live: the six new functions, the two SELECT-only policies on
  `client_outreach_logs`, and the four seeded settings (caps as JSON numbers, email template as
  an object, SMS template as a string) all read back. A rolled-back transaction as an admin
  showed self-revocation refused, a granted role carrying `granted_at`, a revocation succeeding;
  as a client it logged one email and `outreach_quota('email')` reported `used 1 / cap 5 /
  remaining 4`, with `leaked_logs` 0 and the admin count unchanged afterwards.
- Section 22, audit (`0028`): the eight new columns are live; a rolled-back `system_admin`
  transaction granted, extended and revoked a `vendor_pro_monthly` and each step carried the
  acting admin (`recorded_by`, `extended_by` and `revoked_by` all the same id and
  `brochrisjerry@gmail.com`), with `leaked_test_rows` 0 afterwards.
- Section 22, live schema: the four admin entitlement functions exist and the only policies on
  `user_entitlements` remain the owner read and the admin read — no client write policy. A
  rolled-back transaction (as a `system_admin` JWT) granted a `vendor_pro_monthly`, extended it
  by a month and revoked it; the row was gone afterwards (`total_entitlement_rows` back to 0).
- Vercel: deployment state, alias and build details read through the Vercel API
  (section 19).

## Not checked in a browser

- **The admin editor** (`/admin/content`, "Pages & content") was never opened. The company
  pages are known to be editable only from the seed rows and the shared form code.
- **`/about`, `/how-it-works`, `/contact` rendering from the database** was not seen. The
  routes answer 200 and the fallback copy is identical to the seeded copy, so a `curl`
  cannot tell the two apart; the hand-off from the query to the layout is unverified
  visually.
- **The vendor Profile tab phone field** was not exercised: it needs a signed-in vendor, and
  neither the read of `vendor_contacts` nor the upsert was run through the UI.
- **A page promoted to the header** was not clicked. No page currently has
  `nav_location = 'header'`, so the render and the client-side navigation were verified by
  the route typing and the unit test, not by using it.
- **The tab title and share card** were read from the SSR HTML only; no browser tab or
  social preview was inspected.
- **The deployed Vercel site** was not browsed: Deployment Protection redirects an
  unauthenticated request to SSO.
- **The generic `/$slug` route** was read from the server-rendered HTML only. No page created
  in the editor was clicked through in a browser, and the header link to one was not clicked.
- **The admin content editor's reserved-slug warning** was not seen: the markup and
  `slugHint()` are unit-tested, but no admin session opened the form.
- **Registration was not signed up for real**: the two-role form, the planner fields appearing
  for `Event Planner`, and the planner signup payload were not exercised in a browser.
- **The vendor governance actions** (suspend/blacklist/reinstate), the suspended-vendor
  studio banner and the “no new booking requests” trigger were reviewed in code and exist on
  the live schema, but no vendor was suspended in a signed-in session.
- **Paid tiers were not purchased or granted**: no `user_entitlements` row exists, so the
  pricing panel was never seen in its “Active” state and the Pro sort/badge was never seen
  with a Pro vendor present. The admin Pro pill therefore has not been seen rendered either.
- **The hero fix was not looked at**: the button change is a class/variant swap and the build
  passes, but no browser was opened to confirm the contrast on the emerald gradient.
- **No email or SMS was actually sent**: `RESEND_API_KEY` and the Termii keys are not set in
  `.env`, so the server functions were exercised only for their unconfigured branch and the
  database-side quota/logging was tested through SQL, not through a delivery.
- **`/admin/admins` and `/admin/communications` were not clicked through**: both need a
  signed-in `system_admin`, and the role and quota functions were verified by rolled-back SQL
  instead of the screens.
- **The Social channels editor and the branded pills were not seen**: no admin session opened
  `/admin/content`, and the storefront pills were not looked at in a browser. The Eloity mark is
  the real icon asset, but its 20px pill rendering was not inspected visually.
- **No invitation was sent or claimed end to end**: `RESEND_API_KEY` is not set on this
  deployment, so delivery falls back to the copyable link, and no real signup/password form was
  submitted (no browser, and creating a test account would leave a real user behind). The accept
  path was only exercised by the rolled-back mismatch check; a genuine first-time claim, the
  confirmation-required branch and the desk's copy/resend buttons were not clicked.

Unchanged from the earlier record below: no signed-in click-through of the admin desks, the
claim flow, or OTP/Google sign-in; no charts under production volume.

## Still open — 3 December

1. ~~**A new content page has no route.**~~ **Closed on 3 December** — section 20 adds the
   catch-all `/$slug` route, and `HeaderPageLink` links to it through the router. What is left
   is layout: every editor-created page shares one generic hero/prose/card layout, so a page
   that needs its own design still needs a route.
2. **Header overflow.** The compact header has no overflow menu, so promoting several pages
   wraps the nav rather than collapsing it.
3. **Company pages are not in the footer.** They are published with `nav_location = 'none'`
   because the header already links them; an admin who wants both must duplicate the link by
   choosing `footer` and accepting the header duplicate is deduped by path.
4. **Vercel Deployment Protection** is still on for production; whether that is intended for
   a public launch is a dashboard decision.
5. ~~**Paid tiers need an operations screen.**~~ **Closed on 3 December** — section 22 adds
   `/admin/entitlements`: find the account, record the amount/reference/term, extend or revoke.
   Exports and vendor revenue statements are still not built and are deliberately not sold in
   the pricing panel until they are.
6. Carried over from 2 December: real escrow, delivery gateways (Termii SMS, WhatsApp
   templates, email), configurable budget weights, a planner inquiry desk, and the Supabase
   dashboard auth/SMTP settings. Vendor suspension itself now ships (section 21).

## Earlier work — 1–2 December

The rest of this document is the 1–2 December record carried over unchanged (its headings
are one level down so it nests under this one). It covers onboarding, payouts, the admin
portal, vendor search, deal tokens, workspace switching, payment schedules, the call sheet,
the vendor-tagged timeline, the 50/30/20 template, the booking-scoped vendor phone and the
first pass at editable legal copy.

### At a glance — 1–2 December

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

### Commit timeline — 1 December

| Commit | Subject |
| :--- | :--- |
| `a1e677b` | Give Event Planners their own signup and sync bookings three ways. |
| `7ce38b8` | Move payouts behind booking-scoped RLS and give admins a real control room. |
| `30d7fb7` | Give couples a real vendor search: keywords, tiers and plan location. |
| `34161a0` | Turn external vendor requests into claimable RFP links. |
| `3e9f472` | Merge Lovable's dependency bump and regenerated Supabase types. |
| `96f56f0` | Keep the RFP pitch readable when the couple sends the request. |

### 1. Onboarding: three join paths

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

### 2. Payout privacy and blackout dates (`0014`)

Payout details moved off the publicly-readable `vendors` table into
**`vendor_payout_accounts`** (NUBAN-checked account number). Anonymous has no privilege;
the owner reads and writes; a couple or planner sees the account only once a booking
exists; admins read. `src/lib/package.ts` fetches them under RLS and prints a **Where to
pay** table for contracted vendors only. The platform never holds funds.

**`vendor_unavailability`** (owner-only, private `reason`) backs the vendor Calendar tab.
Public search reads the narrow **`vendor_busy_dates`** view (vendor + date, no reason) and
drops vendors with a blackout on the selected date.

### 3. Admin portal (`0015`)

`/admin` is a dedicated control room behind `system_admin`, with its own `AdminShell`:
grouped drawer, global search across vendors/plans/profiles, quick actions, and
couple/vendor preview links. Seven desks: dashboard KPIs and charts, vendors (approve /
decline / reopen + payout audit), planners, weddings, bookings ledger, categories and
system (quota, edit log, broadcast, per-plan edit reset).

Reads rely on new `system_admin` SELECT policies on nine tables plus
`get_platform_analytics()`; writes stay behind `has_role` checks in
`admin_broadcast()` and `admin_reset_plan_edits()`. There is deliberately no direct
table write for plans, bookings or profiles.

### 4. Vendor search that matches the cards (`0016` + `34161a0`)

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

### 5. Deal-token bridge for external vendors (`0017`)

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

### 6. Accepting a claimed vendor: booking + budget (`0018`)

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

### 7. Sign-up paths and workspace switching (`0019`)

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

### 8. Payment schedules (`0020`–`0021`)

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

### 9. Printable day-of call sheet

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

### 10. Vendor-tagged timeline (`0022`)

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

### 11. Eloity, private phone numbers, no WhatsApp blocks (`0022`)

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

### 12. 50 / 30 / 20 milestone template (`0022`)

`seed_booking_milestones(_booking)` creates the Nigerian split from the agreed fee:
procurement deposit 50% due today, progress payment 30% due 14 days before the wedding
(clamped to today), completion balance 20% due on the wedding day. It refuses a second
schedule, refuses a zero fee, and checks the caller is a booking participant or plan owner.
The empty-schedule button now calls it instead of inserting a 50/50 pair client-side;
`seedSchedule` mirrors the numbers and is tested. The "escrow" wording stays honest: the
platform records due dates and amounts received, and the UI says money moves between couple
and vendor directly. Product model and unpaid roadmap (couple pass, vendor Pro, real escrow,
signup blueprint): [product-model-2026-12-02.md](product-model-2026-12-02.md).

### 13. Vendor phone numbers become booking-scoped (`0023`)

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

### 14. Legal pages and landing copy are editable (`0023`)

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

### New files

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

### Verification performed — 1–2 December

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

### Still open — 2 December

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
