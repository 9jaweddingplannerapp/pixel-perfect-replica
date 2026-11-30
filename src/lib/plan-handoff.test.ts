import { describe, it, expect } from "vitest";
import { handoffPath, handoffState, normalizeHandoffCode } from "./plan-handoff";

describe("normalizeHandoffCode", () => {
  it("upper-cases and strips spaces and punctuation", () => {
    expect(normalizeHandoffCode(" ab-cd 12/ ")).toBe("ABCD12");
  });

  it("keeps an already clean code", () => {
    expect(normalizeHandoffCode("7KQ9M2XP")).toBe("7KQ9M2XP");
  });
});

describe("handoffPath", () => {
  it("builds a claim path", () => {
    expect(handoffPath("ab-cd12")).toBe("/claim/ABCD12");
  });

  it("joins the origin without a double slash", () => {
    expect(handoffPath("ABCD12", "https://9ja.example/")).toBe("https://9ja.example/claim/ABCD12");
  });
});

describe("handoffState", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");

  it("reports a linked couple before anything else", () => {
    expect(handoffState({ couple_user_id: "user-1", handoff_code: "ABCD12" }, now)).toEqual({ status: "claimed" });
  });

  it("has no link before one is created", () => {
    expect(handoffState({}, now)).toEqual({ status: "none" });
  });

  it("keeps a live code as pending with its expiry", () => {
    expect(handoffState({ handoff_code: "abcd12", handoff_expires_at: "2026-12-05T12:00:00.000Z" }, now)).toEqual({
      status: "pending",
      code: "ABCD12",
      expiresAt: "2026-12-05T12:00:00.000Z",
    });
  });

  it("marks a past expiry as expired", () => {
    expect(handoffState({ handoff_code: "ABCD12", handoff_expires_at: "2026-11-27T12:00:00.000Z" }, now)).toEqual({
      status: "expired",
    });
  });
});
