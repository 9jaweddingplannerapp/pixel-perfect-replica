import { describe, it, expect } from "vitest";
import { buildCallSheet, callSheetTime, type CallSheetAppointment, type CallSheetBooking, type CallSheetEvent } from "./call-sheet";

const booking = (over: Partial<CallSheetBooking> = {}): CallSheetBooking => ({
  id: "b1",
  service: "Catering",
  status: "CONFIRMED",
  details: "Jollof for 150",
  notes: null,
  requested_at: "2027-03-20T09:00:00Z",
  wedding_date: "2027-03-20",
  location: "Lagos",
  vendors: { business_name: "Gold Catering", phone: "0803 000 0000", city: "Lekki", state: "Lagos" },
  ...over,
});

const appointment = (over: Partial<CallSheetAppointment> = {}): CallSheetAppointment => ({
  id: "a1",
  booking_id: "b1",
  starts_at: "2027-03-20T11:00:00Z",
  location: "Ikoyi",
  type: "Load-in",
  status: "scheduled",
  notes: null,
  ...over,
});

const event = (over: Partial<CallSheetEvent> = {}): CallSheetEvent => ({
  id: "e1",
  ceremony: "Traditional",
  title: "Bride's entrance",
  start_time: "12:10",
  duration_minutes: 20,
  owner: "Bride's family",
  notes: null,
  done: true,
  sort_order: 1,
  ...over,
});

describe("buildCallSheet", () => {
  it("lists only signed bookings", () => {
    const sheet = buildCallSheet(
      [
        booking({ id: "b1", status: "CONFIRMED" }),
        booking({ id: "b2", status: "PENDING_VENDOR_CONFIRMATION" }),
        booking({ id: "b3", status: "DECLINED" }),
        booking({ id: "b4", status: "COMPLETED" }),
        booking({ id: "b5", status: "IN_PROGRESS" }),
      ],
      [],
      [],
    );
    expect(sheet.vendors.map((v) => v.bookingId)).toEqual(["b1", "b4", "b5"]);
    expect(sheet.stats.vendors).toBe(3);
  });

  it("uses the earliest live appointment as the arrival", () => {
    const sheet = buildCallSheet(
      [booking()],
      [
        appointment({ id: "a2", starts_at: "2027-03-20T13:00:00Z" }),
        appointment({ id: "a1", starts_at: "2027-03-20T11:00:00Z" }),
        appointment({ id: "a3", starts_at: "2027-03-20T08:00:00Z", status: "cancelled" }),
      ],
      [],
    );
    expect(sheet.vendors[0].arrivalSource).toBe("appointment");
    expect(sheet.vendors[0].arrival).toBe("2027-03-20T11:00:00Z");
    expect(sheet.vendors[0].appointments).toHaveLength(2);
  });

  it("falls back to the booking request time, then to no arrival", () => {
    const fromRequest = buildCallSheet([booking()], [], []).vendors[0];
    expect(fromRequest.arrivalSource).toBe("booking");
    expect(fromRequest.arrival).toBe("2027-03-20T09:00:00Z");

    const none = buildCallSheet([booking({ requested_at: null })], [], []).vendors[0];
    expect(none.arrival).toBeNull();
    expect(none.arrivalSource).toBe("none");
  });

  it("collects service and appointment notes, ignoring blanks", () => {
    const sheet = buildCallSheet(
      [booking({ notes: "  " })],
      [appointment({ notes: "Use service entrance" })],
      [],
    );
    expect(sheet.vendors[0].notes).toEqual(["Jollof for 150", "Use service entrance"]);
  });

  it("prefers the appointment location, then the booking, then the vendor city", () => {
    expect(buildCallSheet([booking()], [appointment()], []).vendors[0].where).toBe("Ikoyi, Lagos, Lekki");
    expect(buildCallSheet([booking({ location: "Lagos" })], [], []).vendors[0].where).toBe("Lagos, Lekki");
    expect(buildCallSheet([booking({ location: null, vendors: { city: "Ikeja", state: "Lagos" } })], [], []).vendors[0].where).toBe("Ikeja, Lagos");
  });

  it("sorts vendors by arrival and leaves unscheduled ones last", () => {
    const sheet = buildCallSheet(
      [
        booking({ id: "late", vendors: { business_name: "Zed Decor" }, requested_at: "2027-03-20T15:00:00Z" }),
        booking({ id: "none", vendors: { business_name: "Alpha Band" }, requested_at: null }),
        booking({ id: "early", vendors: { business_name: "Gold Catering" }, requested_at: "2027-03-20T07:00:00Z" }),
      ],
      [],
      [],
    );
    expect(sheet.vendors.map((v) => v.vendorName)).toEqual(["Gold Catering", "Zed Decor", "Alpha Band"]);
    expect(sheet.stats.withArrival).toBe(2);
  });

  it("prints the programme in time order and counts it", () => {
    const sheet = buildCallSheet([], [], [event({ id: "e2", start_time: "14:00", title: "Food service" }), event({ id: "e1" })]);
    expect(sheet.programme.map((e) => e.title)).toEqual(["Bride's entrance", "Food service"]);
    expect(sheet.stats.events).toBe(2);
  });

  it("returns an empty sheet when nothing is confirmed", () => {
    const sheet = buildCallSheet([], [], []);
    expect(sheet.vendors).toEqual([]);
    expect(sheet.stats).toEqual({ vendors: 0, withArrival: 0, appointments: 0, events: 0, tagged: 0 });
  });

  it("moves booking-tagged items under that vendor and leaves the rest whole-day", () => {
    const sheet = buildCallSheet(
      [booking({ vendor_id: "v1" })],
      [],
      [event({ id: "e1", booking_id: "b1", vendor_id: "v1" }), event({ id: "e2", title: "Whole-day" })],
    );
    expect(sheet.vendors[0].events.map((e) => e.id)).toEqual(["e1"]);
    expect(sheet.programme.map((e) => e.id)).toEqual(["e2"]);
    expect(sheet.stats.tagged).toBe(1);
  });

  it("assigns a vendor-only item once when that vendor has two bookings", () => {
    const sheet = buildCallSheet(
      [
        booking({ id: "b1", vendor_id: "v1", requested_at: "2027-03-20T08:00:00Z" }),
        booking({ id: "b2", vendor_id: "v1", service: "Cocktails", requested_at: "2027-03-20T09:00:00Z" }),
      ],
      [],
      [event({ id: "e1", vendor_id: "v1" })],
    );
    expect(sheet.vendors[0].events).toHaveLength(1);
    expect(sheet.vendors[1].events).toHaveLength(0);
    expect(sheet.programme).toHaveLength(0);
  });

  it("keeps an item tagged to an unconfirmed vendor in the whole-day list", () => {
    const sheet = buildCallSheet(
      [booking({ status: "PENDING_VENDOR_CONFIRMATION", vendor_id: "v9" })],
      [],
      [event({ vendor_id: "v9" })],
    );
    expect(sheet.programme).toHaveLength(1);
    expect(sheet.stats.tagged).toBe(0);
  });
});

describe("callSheetTime", () => {
  it("renders Lagos wall-clock time", () => {
    expect(callSheetTime("2027-03-20T09:30:00Z")).toBe("10:30");
  });

  it("handles missing and invalid values", () => {
    expect(callSheetTime(null)).toBe("Time not set");
    expect(callSheetTime("not-a-date")).toBe("Time not set");
  });
});
