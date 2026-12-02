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
   booking, the service notes, and that vendor's running order.
4. **Whole-day running order** — the timeline items *not* tagged to any vendor, grouped by
   ceremony, with owner, notes and whether each item is confirmed.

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
| Vendor running order | `plan_timeline` items tagged to that booking (`booking_id`) or vendor (`vendor_id`), in time order |
| Whole-day running order | untagged `plan_timeline` items, sorted by `start_time` then `sort_order` |
| Planner contact | `wedding_plans.planner_id` → `vendors.business_name` / `phone` |

Times are printed in **Africa/Lagos** wall-clock time (`callSheetTime`), so a UTC instant
from an appointment reads as the time people will actually see on the day. Times are never
invented: a vendor with no appointment and no booking request shows "Time not set".

## Tagging the timeline

`plan_timeline.vendor_id` and `plan_timeline.booking_id` (migration `0022`) place an item
with a vendor. On **Plan → Day-of timeline**, each item has a select: *Whole day (no
vendor)* or one of the plan's bookings ("Gold Catering · Catering"). Choosing a booking
sets `booking_id` and `vendor_id`; the `plan_timeline_tag` trigger derives the vendor from
the booking, rejects a booking from another plan and rejects a mismatched vendor, so the
two columns cannot disagree.

A tagged item is printed once — under its booking, or under the first confirmed booking of
that vendor when only `vendor_id` is set. Items tagged to a vendor that has no confirmed
booking stay in the whole-day list, because that vendor has no card. Anything untagged
remains plan-wide, which is still the right place for the church service, the MC script and
family rites.

## Using it

Tag the items first, then press **Print call sheet** on **Plan → Day-of timeline**; it
downloads `<couple-names>-call-sheet.html`. The file is self-contained (inline print CSS, no assets),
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

- An item belongs to one vendor only; shared moments (both families entering) stay untagged.
- Contacts are whatever was typed into the vendor profile; the platform does not verify
  phone numbers.
- Printing is a download, not a server-rendered PDF — the browser's print dialogue handles
  page size and copies.
- Rescheduled appointments show their new time; the sheet does not print a change history.

## Verification

- `npx vitest run src/lib/call-sheet.test.ts` → 13/13: status filtering, earliest live
  appointment, cancellation ignored, booking-request fallback, no-arrival state, note
  collection, location precedence and de-duplication, arrival ordering, programme ordering
  and stats, booking tagging, vendor-only tagging with two bookings, unconfirmed-vendor
  items staying whole-day, Lagos time formatting.
- `npm run build`, `npx tsc --noEmit`.
- Not checked: the downloaded HTML in a browser, and a real print preview.
