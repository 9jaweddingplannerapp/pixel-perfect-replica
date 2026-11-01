import { describe, it, expect } from "vitest";
import { vendorNextStatuses, clientNextStatuses, validCategoryCount } from "./booking-rules";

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
});
