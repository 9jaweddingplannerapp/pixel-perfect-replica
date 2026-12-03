import { describe, expect, it } from "vitest";
import { isPlausiblePhone, vendorPhone } from "./vendor-contact";

describe("vendorPhone", () => {
  it("reads the guarded contact row", () => {
    expect(vendorPhone({ vendor_contacts: { phone: " 0803 000 0000 " } })).toBe("0803 000 0000");
  });

  it("accepts the array shape Supabase returns when the embed is not one-to-one", () => {
    expect(vendorPhone({ vendor_contacts: [{ phone: "0701 111 1111" }] })).toBe("0701 111 1111");
  });

  it("returns null when row-level security withheld the contact row", () => {
    expect(vendorPhone({ vendor_contacts: null })).toBeNull();
    expect(vendorPhone({ vendor_contacts: [] })).toBeNull();
    expect(vendorPhone({ vendor_contacts: { phone: "   " } })).toBeNull();
    expect(vendorPhone({})).toBeNull();
    expect(vendorPhone(null)).toBeNull();
  });

  it("reads a direct vendor_contacts row for the owner and admin views", () => {
    expect(vendorPhone({ phone: "0809 555 4444" })).toBe("0809 555 4444");
  });
});

describe("isPlausiblePhone", () => {
  it("accepts Nigerian formats and clears", () => {
    expect(isPlausiblePhone("+234 803 000 0000")).toBe(true);
    expect(isPlausiblePhone("0803-000-0000")).toBe(true);
    expect(isPlausiblePhone("(0803) 000 0000")).toBe(true);
    expect(isPlausiblePhone("   ")).toBe(true);
  });

  it("rejects letters, dialling text and numbers that are too short", () => {
    expect(isPlausiblePhone("call me")).toBe(false);
    expect(isPlausiblePhone("0803 CALL")).toBe(false);
    expect(isPlausiblePhone("12345")).toBe(false);
  });
});
