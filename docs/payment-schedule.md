# Booking payment schedules (deposit → milestones → balance)

A Nigerian vendor agreement is rarely one payment: a deposit secures the date, one or two
milestones follow (tasting, fittings, final headcount) and the balance settles before the
wedding. `bookings.agreed_fee` + `amount_received` could only describe the total, so the
couple's package and the vendor's dossier could never say *what* was due *when*.

This is the implementation record for `booking_payments` (migrations `0020`, `0021`).

## Data model

| Column | Purpose |
| :--- | :--- |
| `booking_id` | FK to `bookings`, cascade delete. Immutable after insert. |
| `label` | Free text ("Deposit", "Balance before wedding"); blank becomes "Milestone". |
| `kind` | `deposit` \| `milestone` \| `balance` — grouping only, no ordering rules. |
| `amount` | What is due for this milestone. |
| `paid` | What has actually been received against it. |
| `due_date` | Optional date used for due/overdue state. |
| `paid_at` | Set automatically the first time `paid > 0`, cleared when it returns to 0. |
| `sort` | Manual order for display. |

RLS: the couple, the vendor and the plan's planner can read and write — policy is
`is_booking_participant(booking_id) OR owns_plan(booking_plan(booking_id))`. `anon` has no
grant; `service_role` has full access.

## The booking totals are derived, not typed

`sync_booking_payment_totals()` runs `AFTER INSERT OR UPDATE OR DELETE` on
`booking_payments` and rewrites the booking:

- `agreed_fee` = sum of milestone `amount`
- `amount_received` = sum of milestone `paid`

Once a booking has at least one milestone, `bookings_guard` rejects any direct change to
those two columns with *"This booking is paid on a schedule — edit the milestones instead"*.
That is what keeps the package, the dossier and the schedule from drifting apart.

The bypass is deliberately narrow (`0021`): the trigger sets `app.payment_split` to the
**exact booking id** being synced and clears it immediately after the update. An earlier
version used an `'on'` flag left set for the rest of the transaction, which a probe showed
let a later direct write through in the same transaction; `0021` fixed that. Status
transitions are unaffected — the guard still enforces them (`CANCELLED` by the couple,
`IN_PROGRESS` by the vendor, and so on).

Deleting the last milestone leaves the booking's totals as they were, so removing a
schedule does not silently wipe the fee.

Validation in `booking_payments_guard`:

- `paid >= 0` and `paid <= amount` (overpayment is refused, matching "outstanding balance"
  semantics; raise the milestone amount first).
- `booking_id` cannot be changed.
- `paid_at` and `updated_at` are server-owned.

## Backfill

Every existing booking with a fee got one `balance` milestone for `agreed_fee`, with
`paid = min(amount_received, agreed_fee)` and `paid_at` when money had been received. Old
bookings therefore show up as a single "Agreed fee" line and keep their totals.

## UI

`src/components/payment-schedule.tsx` is used by both workspaces:

| Surface | Behaviour |
| :--- | :--- |
| Vendor studio → Payments | Full editor per booking: add a milestone (label, type, amount, due date), edit amount/received/due inline, delete a milestone. |
| Couple → book a vendor → Active bookings | Read-only schedule per booking with amount, received, balance and status. |
| Empty schedule (editable) | **Deposit 50% + balance 50%** seeds two milestones from the agreed fee; the remainder is rounded onto the balance so the sum is exact. |
| Totals strip | Scheduled, received and outstanding for that booking. |

Milestone state (`src/lib/payment-schedule.ts`): `Paid` wins over `Overdue`, then
`Overdue` (past due and not settled), then `Part-paid`, else `Due`.

## Package and dossier

`src/lib/package.ts` now reads `booking_payments` for the plan's bookings and for the
vendor's bookings:

- **Couple package** — a *Vendor payment schedule* table (vendor, milestone, due, amount,
  received, outstanding, status) plus a *Milestone balance due* line in the payment
  summary.
- **Vendor client dossier** — a *Payment schedule* table across all clients and a
  *Milestone balance due* line in the payment audit.

Both PDFs (HTML downloads) stay consistent with the bookings because the booking totals
they already print come from the same milestones.

## Limits

- No reminders or notifications are sent when a milestone falls due; the schedule is a
  record, not a payment gateway. The platform never collects or holds funds.
- Payments are self-reported by the vendor (or planner) and are not independently
  verified, same as the rest of the payment tracker.
- No milestone templates beyond the 50/50 seed, and no automatic re-split when the agreed
  fee changes: edit the milestones and the booking totals follow.
- Overpayment is blocked at the milestone; there is no credit/refund model.

## Verification

- `npm run build`, `npx tsc --noEmit`, `npx drizzle-kit check` (22 migrations).
- `npx vitest run src/lib/payment-schedule.test.ts` → 9/9 (states, totals, seed rounding).
- Rolled-back probes on real bookings:
  - deposit 300,000 paid in full → booking fee 300,000 / received 300,000;
  - adding a 200,000 balance → fee 500,000 / received 300,000;
  - part-paying 50,000 → received 350,000;
  - deleting the balance → fee 300,000 / received 300,000;
  - overpaying a milestone → rejected with "Amount received cannot exceed the milestone
    amount";
  - direct `bookings.amount_received` write with a schedule → rejected after `0021`;
  - cancelling the booking as the plan owner → still allowed with a schedule present.
- Not checked: a browser click-through of the editor, and the generated HTML package in a
  real download.
