# The deal-token bridge (external vendor RFPs)

Nigeria's wedding market runs on WhatsApp and phone calls, and Google Business Profiles
expose phone numbers, not inboxes. A plain "Contact vendor" button therefore leaks the
deal: the planner messages the artisan directly, negotiates off-platform, and the
platform ends up with no request, no booking and no record.

The deal-token bridge keeps the first contact inside the platform without adding friction
for the vendor:

```text
External directory card
     │  planner writes the brief + budget
     ▼
external_vendor_invites row  ──►  unique token: rfp_<32 hex>
     │
     ├─ WhatsApp  (pre-filled pitch + link, sent from the planner's own number)
     ├─ SMS       (short alert + link)
     └─ Copy link (for any other channel)
     ▼
/invites/rfp_…  public landing page: money and details first
     │  vendor taps “Accept request”
     ▼
claim_external_invite()  →  pending vendor profile (or the vendor's existing one)
     │
     └─ planner sees “Claimed”, the vendor appears as a platform vendor
```

## Data model — migration `0017_external_invite_tokens.sql`

`external_vendor_invites` already held the request (plan, vendor listing, budget, brief,
status). The migration adds:

| Column | Purpose |
| :--- | :--- |
| `invite_token` | Public, unguessable RFP token (`rfp_` + 32 hex), unique index. |
| `viewed_at` | First open of the link — the delivery receipt for the planner. |
| `claimed_at`, `claimed_by`, `claimed_vendor_id` | The one-tap claim, stamped by the RPC only. |
| `notified_channels` | Which channels the planner actually used (`whatsapp`, `sms`, `link`). |
| `last_notified_at` | Last dispatch timestamp. |

Status keeps its existing vocabulary, so old rows and the dispatch list keep working:
`sent` → `viewed` → `accepted` (**shown as “Claimed”**) or `declined`.

`external_invites_guard()` now treats `invite_token`, `viewed_at` and the claim stamps as
server-owned. The RPCs open a transaction-local flag (`app.invite_claim = 'on'`) so the
definer functions can write them; plan owners cannot.

## Public RPCs

All four are `SECURITY DEFINER`, `search_path = public`, and revoke `PUBLIC` execute
before granting the roles they need.

| RPC | Caller | Returns |
| :--- | :--- | :--- |
| `get_external_invite(_token)` | anon + authenticated | `{ ok, status, category, vendor_name, budget_allocated, wedding_date, couple_names, planner_name, venue, city, state, guest_count, currency, requirements, claimed }` |
| `mark_external_invite_viewed(_token)` | anon + authenticated | `{ ok, status, viewed_at }` |
| `claim_external_invite(_token)` | authenticated | `{ ok, vendor_id, business_name, created_profile, already_claimed }` |
| `decline_external_invite(_token)` | anon + authenticated | `{ ok, status }` |

The proposal payload deliberately leaves out the invite id, plan id, planner contact
details and the vendor's email/phone. Planner details and the tracked chat open only after
the claim.

## Claim semantics

1. `claim` requires a signed-in account (`auth.uid()`), so the vendor row has an owner.
2. If the caller already has a vendor profile, the request is attached to it.
3. If not, a vendor row is created from the directory data already in the invite —
   business name, category, city, state, phone — with the existing `pending` status, and
   the `vendor` role is added so they can reach `/vendor`. An admin still approves the
   profile through the admin portal.
4. Repeat claims by the same account are idempotent; a claim by a different account is
   refused, and a declined request cannot be claimed.

Claiming does **not** create a booking. The planner still sends the booking request from
the vendor profile (or the plan's vendor tab), which is what opens `BookingChat`. That
keeps `bookings.client_id` honest: only the account that requested the job creates it.

## Planner side

`ExternalVendorMailbox` (plan → Vendors → *External Directory & Discovery*) now:

- saves the brief and generates the token,
- shows the RFP link with **Copy**, **WhatsApp** and **Send by SMS** actions,
- writes the channels used into `notified_channels` as each one is tapped,
- leaves email delivery out of the flow (no SMTP/provider is wired).

The dispatch list above the results shows status, channels used and `Claimed <date> · now
a platform vendor`, plus a **RFP link** button to re-send a link without recreating the
request. Once a request is claimed the row gains **Accept & book**, and after conversion
it reads `Booked <date> · ₦<amount> synced to the budget`.

## Vendor side

`/invites/$token` (`src/routes/invites.$token.tsx`) is public and shows, in order:

1. the allocated budget (or “open — quote on the brief”),
2. date, location, guest count and who requested it,
3. the requirements text,
4. **Accept request & open a chat** (signed in) or sign-in / create-account actions.

Out-of-date links, declined requests and already-claimed requests each get their own
state instead of an error page.

## Accepting the vendor: booking + budget (migration `0018`)

A claim only reserves the job. The planner accepts the vendor from the dispatch list —
the row shows **Accept & book** once the request is claimed — and
`convert_external_invite_to_booking()` (authenticated only) does the rest in one
transaction:

| Field | Value |
| :--- | :--- |
| `bookings.client_id` | **the invite's `client_id`** — the account that sent the RFP, never the vendor who claimed it |
| `bookings.vendor_id` | the claimed vendor (`claimed_vendor_id`) |
| `bookings.planner_id` / `planner_name` | filled by `bookings_plan_attribution`, like every other booking |
| `bookings.service` | the service the planner confirms (defaults to the invite category) |
| `bookings.agreed_fee` | the agreed amount (defaults to the budget offered in the RFP) |
| `bookings.status` | `PENDING_VENDOR_CONFIRMATION`, so the vendor still confirms the job |

Only the couple or the plan's planner (or an admin) can accept; the claimed vendor
cannot. The RPC is idempotent — a second call returns the existing booking instead of
duplicating it — and the existing `bookings_no_dup` index guards the same case at the
table level.

### Budget sync

The same call writes one `budget_items` row so the package and the budget tab stay
accurate:

| Field | Value |
| :--- | :--- |
| `category` | mapped from the vendor category to the expense form's buckets (Caterer → Catering, Photographer → Photography & Video, …; unknown → Other) |
| `description` | `<business name> · <service>` |
| `estimated` / `actual` | the agreed amount |
| `paid` | 0 — payments are still recorded by hand |
| `expense_date` | the wedding date |
| `notes` | the RFP token prefix, so the row is traceable |

The invite stores `booking_id`, `budget_item_id`, `agreed_amount`, `converted_at` and
`converted_by`; the guard keeps those server-owned, like the token and the claim stamps.
If the planner later edits `bookings.agreed_fee`, the `sync_invite_booking_budget` trigger
updates the linked expense and `agreed_amount`, so the two never drift apart.

## Notification channels

| Channel | Status |
| :--- | :--- |
| Planner's WhatsApp (`wa.me` deep link, pre-filled pitch) | Implemented in the drawer. |
| Planner's SMS (`sms:` deep link, short alert) | Implemented in the drawer. |
| Copied link for any other channel | Implemented. |
| Platform SMS gateway (Termii et al.) | **Not wired** — needs `TERMII_API_KEY` and a server function; the client never holds the key. |
| WhatsApp Business API template | **Not wired** — needs a Meta business number and template approval. |
| Email | **Not wired** — Google listings rarely expose it, and there is no provider configured. |

Wiring a gateway means one server-side function that takes an invite id, reads the token
and calls the provider; nothing in this flow has to change shape for it. Until then the
drawer says plainly that delivery happens from the planner's phone.

## Platform moats (what exists today)

- The brief, budget, status and claim are recorded against the wedding plan, so the
  planner's vendor shortlist and package stay accurate.
- Claimed vendors become real, searchable platform vendors with a profile to complete and
  ratings after completed bookings.
- The tracked chat exists as soon as a booking is created, and messages stay on the
  booking record.

The loop is closed from request to booking and budget. Still to build: the printable
day-of call sheet that pulls every booked vendor, and milestone payment receipts for
external vendors.

## Security notes

- Tokens are 96 bits of entropy from `gen_random_uuid()`, unique-indexed, and never
  listed publicly.
- The landing page can be opened signed-out; claiming cannot.
- The guard blocks forged claims, and the RPCs are the only writers of claim columns.
- `notified_channels` is written by the plan owner, which is safe: it is a note of what
  the planner did, not an authorisation.
