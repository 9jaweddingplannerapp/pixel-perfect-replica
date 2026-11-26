import { describe, it, expect } from "vitest";
import { vendorNextStatuses, clientNextStatuses, validCategoryCount, type BookingStatus } from "./booking-rules";

describe("booking rules", () => {
  it("vendor can confirm, decline or reschedule a pending booking", () => {
    expect(vendorNextStatuses("PENDING_VENDOR_CONFIRMATION")).toEqual(["CONFIRMED", "DECLINED", "RESCHEDULE_REQUESTED"]);
  });
  it("client cannot confirm a booking themselves", () => {
    expect(clientNextStatuses("PENDING_VENDOR_CONFIRMATION")).not.toContain("CONFIRMED");
  });
  it("client can accept a reschedule by resubmitting", () => {
    expect(clientNextStatuses("RESCHEDULE_REQUESTED")).toContain("PENDING_VENDOR_CONFIRMATION");
  });
  it("vendor may have at most three categories", () => {
    expect(validCategoryCount(["A", "B", "C"])).toBe(true);
    expect(validCategoryCount(["A", "B", "C", "D"])).toBe(false);
    expect(validCategoryCount([])).toBe(false);
  });
  it("runs the full confirmed -> in progress -> completed vendor lifecycle", () => {
    expect(vendorNextStatuses("CONFIRMED")).toEqual(["IN_PROGRESS", "RESCHEDULE_REQUESTED", "CANCELLED"]);
    expect(vendorNextStatuses("IN_PROGRESS")).toEqual(["COMPLETED"]);
    expect(vendorNextStatuses("COMPLETED")).toEqual([]);
    expect(vendorNextStatuses("DECLINED")).toEqual([]);
    expect(vendorNextStatuses("CANCELLED")).toEqual([]);
  });
  it("never lets the client complete a booking or restart a closed one", () => {
    const closed: BookingStatus[] = ["COMPLETED", "DECLINED", "CANCELLED"];
    for (const status of closed) {
      expect(clientNextStatuses(status)).toEqual([]);
      expect(clientNextStatuses(status)).not.toContain("COMPLETED");
    }
  });
  it("gives the client no way to start work on a confirmed booking", () => {
    expect(clientNextStatuses("CONFIRMED")).toEqual(["CANCELLED"]);
    expect(clientNextStatuses("IN_PROGRESS")).toEqual([]);
  });
});
