# Printable day-of call sheet

The day-of timeline (`plan_timeline`) and appointments already held everything needed for
the wedding morning, but they were two separate screens: the couple printed an hour-by-hour
programme with no vendor contacts, and the vendor list had no arrival times. The call sheet
joins them into one printable page per wedding.

## What it contains

1. **Header** — couple, date, wedding type, venue/city/state, guest count, the plan's
   planner (business name + phone) and the generation timestamp.
2. **Vendor arrivals** — one row per confirmed vendor: arrival time, vendor, service,
   contact phone, where, and the first service note.
3. **Vendor detail** — a card per vendor with arrival (and whether it came from an
   appointment or the booking request), contact, location, every appointment for that
   booking, and the service notes.
4. **Running order** — the plan's day-of timeline grouped by ceremony, in time order, with
   owner, notes and whether each item is confirmed.

Only `CONFIRMED`, `IN_PROGRESS` and `COMPLETED` bookings are included; pending, declined,
rescheduled and cancelled requests never appear on a sheet that people rely on.

## How the fields are derived

`buildCallSheet(bookings, appointments, events)` in `src/lib/call-sheet.ts` is pure and
tested; the download function only fetches and renders.

| Field | Source |
| :--- | :--- |
| Vendor name, phone | `vendors` (embedded through `bookings.vendor_id`) |
| Service | `bookings.service` |
| **Arrival** | earliest appointment for the booking that is not `cancelled`; if none, `bookings.requested_at`; otherwise "Time not set" |
| Where | appointment location, then booking location, then the vendor's city/state — joined without repeating the same value |
| Appointments | all non-cancelled appointments for the booking, oldest first |
| Service notes | `bookings.details`, `bookings.notes`, then each appointment's notes (blank entries dropped) |
| Running order | `plan_timeline` sorted by `start_time` then `sort_order` |
| Planner contact | `wedding_plans.planner_id` → `vendors.business_name` / `phone` |

Times are printed in **Africa/Lagos** wall-clock time (`callSheetTime`), so a UTC instant
from an appointment reads as the time people will actually see on the day. Times are never
invented: a vendor with no appointment and no booking request shows "Time not set".

Timeline items are not vendor-tagged yet (no `plan_timeline.vendor_id`), so the running
order is printed plan-wide rather than under each vendor. That is a deliberate limit, not an
omission — see the follow-up list.

## Using it

On **Plan → Day-of timeline**, the **Print call sheet** button downloads
`<couple-names>-call-sheet.html`. The file is self-contained (inline print CSS, no assets),
opens in any browser and prints with page-break rules that keep each vendor card and
programme section together.

## Data access

`downloadCallSheet` reads:

- `wedding_plans` (own plan, RLS `owns_plan`) with the planner embed,
- `bookings` for the plan (participants or plan owner can read),
- `appointments` for the plan (booking participants),
- `plan_timeline` for the plan (plan owner).

The couple's own plan is readable; appointments created on a planner-owned booking are
readable by the booking participants, which is the same rule the calendar tab already
follows.

## Limits

- No vendor-tagged timeline items yet, so the sheet cannot split the programme by vendor.
- Contacts are whatever was typed into the vendor profile; the platform does not verify
  phone numbers.
- Printing is a download, not a server-rendered PDF — the browser's print dialogue handles
  page size and copies.
- Rescheduled appointments show their new time; the sheet does not print a change history.

## Verification

- `npx vitest run src/lib/call-sheet.test.ts` → 10/10: status filtering, earliest live
  appointment, cancellation ignored, booking-request fallback, no-arrival state, note
  collection, location precedence and de-duplication, arrival ordering, programme ordering
  and stats, Lagos time formatting.
- `npm run build`, `npx tsc --noEmit`.
- Not checked: the downloaded HTML in a browser, and a real print preview.
