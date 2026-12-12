import { describe, expect, it } from "vitest";
import {
  APPOINTMENT_SOON_HOURS,
  PAYMENT_LATE_DAYS,
  appointmentReminderDue,
  dayNumber,
  paymentReminderState,
  reminderDedupeKey,
} from "./reminders";

const now = new Date("2026-12-12T09:00:00Z");

describe("paymentReminderState", () => {
  it("nudges a milestone that is due today or within three days", () => {
    expect(paymentReminderState("2026-12-12", 0, 500_000, now)).toBe("soon");
    expect(paymentReminderState("2026-12-15", 0, 500_000, now)).toBe("soon");
  });

  it("stays quiet further out", () => {
    expect(paymentReminderState("2026-12-16", 0, 500_000, now)).toBeNull();
  });

  it("marks a past due date late, up to the look-back window", () => {
    expect(paymentReminderState("2026-12-11", 0, 500_000, now)).toBe("late");
    expect(paymentReminderState("2026-11-20", 0, 500_000, now)).toBe("late");
    expect(paymentReminderState("2026-10-01", 0, 500_000, now)).toBeNull();
  });

  it("never reminds on paid, empty or dateless milestones", () => {
    expect(paymentReminderState("2026-12-12", 500_000, 500_000, now)).toBeNull();
    expect(paymentReminderState("2026-12-12", 0, 0, now)).toBeNull();
    expect(paymentReminderState(null, 0, 500_000, now)).toBeNull();
    expect(paymentReminderState("not a date", 0, 500_000, now)).toBeNull();
  });

  it("covers the whole late window and one day more", () => {
    const lastDay = new Date(now.getTime() - PAYMENT_LATE_DAYS * 86_400_000).toISOString().slice(0, 10);
    expect(paymentReminderState(lastDay, 0, 100, now)).toBe("late");
  });
});

describe("appointmentReminderDue", () => {
  it("reminds inside the next day only", () => {
    expect(appointmentReminderDue("2026-12-12T20:00:00Z", now)).toBe(true);
    const edge = new Date(now.getTime() + APPOINTMENT_SOON_HOURS * 3_600_000 - 60_000).toISOString();
    expect(appointmentReminderDue(edge, now)).toBe(true);
  });

  it("ignores past, far and unreadable times", () => {
    expect(appointmentReminderDue("2026-12-11T20:00:00Z", now)).toBe(false);
    expect(appointmentReminderDue("2026-12-14T20:00:00Z", now)).toBe(false);
    expect(appointmentReminderDue(null, now)).toBe(false);
    expect(appointmentReminderDue("later", now)).toBe(false);
  });
});

describe("reminderDedupeKey", () => {
  it("carries the date, so a moved slot can remind again", () => {
    const a = reminderDedupeKey("appointment", "a1", "2026-12-13T10:00:00Z", "u1");
    const b = reminderDedupeKey("appointment", "a1", "2026-12-14T10:00:00Z", "u1");
    expect(a).not.toBe(b);
    expect(a).toBe("appt-soon:a1:2026-12-13T10:00:u1");
    expect(reminderDedupeKey("payment", "p1", "2026-12-12", "u1")).toBe("pay:p1:2026-12-12:u1");
  });
});

describe("dayNumber", () => {
  it("reads a date-only string", () => {
    expect(dayNumber("2026-12-12")).toBe(dayNumber("2026-12-12T23:59:00Z"));
    expect(dayNumber("bad")).toBeNull();
  });
});
