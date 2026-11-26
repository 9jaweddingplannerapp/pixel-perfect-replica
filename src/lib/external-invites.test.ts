import { describe, it, expect } from "vitest";
import { INVITE_STATUS_LABEL, nextInviteStatuses, validateInvite } from "./external-invites";

const draft = {
  category: "Caterer",
  vendorName: "Lagos Gold Catering",
  vendorEmail: "hello@lagosgoldcatering.ng",
  state: "Lagos",
  city: "Ikeja",
  budgetAllocated: 1500000,
  message: "We would like a quote for 250 guests on 12 December 2026.",
};

describe("validateInvite", () => {
  it("accepts a complete inquiry", () => {
    expect(validateInvite(draft)).toEqual({ ok: true });
  });

  it("accepts an inquiry without a budget offer", () => {
    expect(validateInvite({ ...draft, budgetAllocated: "" })).toEqual({ ok: true });
  });

  it("rejects a missing service category", () => {
    const r = validateInvite({ ...draft, category: "  " });
    expect(r.ok).toBe(false);
  });

  it("rejects an invalid vendor email", () => {
    const r = validateInvite({ ...draft, vendorEmail: "lagosgoldcatering" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("email");
  });

  it("rejects a missing state", () => {
    expect(validateInvite({ ...draft, state: "" }).ok).toBe(false);
  });

  it("requires a meaningful message", () => {
    expect(validateInvite({ ...draft, message: "Hi" }).ok).toBe(false);
    expect(validateInvite({ ...draft, message: "x".repeat(2001) }).ok).toBe(false);
  });

  it("rejects a negative budget", () => {
    expect(validateInvite({ ...draft, budgetAllocated: -1 }).ok).toBe(false);
  });
});

describe("nextInviteStatuses", () => {
  it("lets a sent inquiry be viewed, accepted or declined", () => {
    expect(nextInviteStatuses("sent")).toEqual(["viewed", "accepted", "declined"]);
  });
  it("lets a viewed inquiry be accepted or declined", () => {
    expect(nextInviteStatuses("viewed")).toEqual(["accepted", "declined"]);
  });
  it("keeps accepted and declined inquiries final", () => {
    expect(nextInviteStatuses("accepted")).toEqual([]);
    expect(nextInviteStatuses("declined")).toEqual([]);
  });
  it("labels every status", () => {
    expect(INVITE_STATUS_LABEL.sent).toBe("Sent");
    expect(INVITE_STATUS_LABEL.declined).toBe("Declined");
  });
});
