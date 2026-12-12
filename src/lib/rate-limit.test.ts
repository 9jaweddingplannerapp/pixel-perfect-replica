import { describe, expect, it } from "vitest";
import { RATE_LIMITS, isRateLimited, retryHint } from "./rate-limit";

describe("rate limits", () => {
  it("blocks at the limit, not before it", () => {
    expect(isRateLimited(0, 20)).toBe(false);
    expect(isRateLimited(19, 20)).toBe(false);
    expect(isRateLimited(20, 20)).toBe(true);
  });

  it("keeps every bucket named and inside a sensible window", () => {
    for (const rule of Object.values(RATE_LIMITS)) {
      expect(rule.bucket.length).toBeGreaterThan(3);
      expect(rule.max).toBeGreaterThan(0);
      expect(rule.windowSeconds).toBeGreaterThan(0);
      expect(rule.message.length).toBeGreaterThan(10);
    }
    expect(new Set(Object.values(RATE_LIMITS).map((r) => r.bucket)).size).toBe(Object.keys(RATE_LIMITS).length);
  });

  it("turns a window into a plain hint", () => {
    expect(retryHint({ ...RATE_LIMITS.aiChat, windowSeconds: 30 })).toBe("Try again in a minute.");
    expect(retryHint(RATE_LIMITS.lifecycleEmail)).toBe("Try again in about 10 minutes.");
  });
});
