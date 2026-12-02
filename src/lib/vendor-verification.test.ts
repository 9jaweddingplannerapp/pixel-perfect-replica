import { describe, it, expect } from "vitest";
import { isKnownSocialHost, normalizeSocialLink, validateSocialLinks, AUTO_APPROVAL_SECONDS, autoApprovalDeadline, secondsUntil } from "./vendor-verification";

describe("social hosts", () => {
  it("recognises Instagram, TikTok, Facebook and Eloity", () => {
    expect(isKnownSocialHost("https://instagram.com/asoandco")).toBe(true);
    expect(isKnownSocialHost("tiktok.com/@asoandco")).toBe(true);
    expect(isKnownSocialHost("www.facebook.com/asoandco")).toBe(true);
    expect(isKnownSocialHost("https://eloity.com/asoandco")).toBe(true);
    expect(isKnownSocialHost("https://www.eloity.com/store/aso-and-co")).toBe(true);
  });

  it("does not treat a look-alike domain as a social profile", () => {
    expect(isKnownSocialHost("https://eloity.com.evil.example/store")).toBe(false);
    expect(isKnownSocialHost("https://noteloity.com/store")).toBe(false);
  });

  it("still accepts any valid website as a link", () => {
    expect(normalizeSocialLink("asoandco.ng")).toBe("https://asoandco.ng/");
    expect(validateSocialLinks("eloity.com/aso, nonsense, https://asoandco.ng").invalid).toEqual(["nonsense"]);
  });
});

describe("40-second window", () => {
  it("closes forty seconds after it starts", () => {
    const start = Date.parse("2027-03-20T10:00:00Z");
    expect(autoApprovalDeadline(start)).toBe("2027-03-20T10:00:40.000Z");
    expect(secondsUntil(autoApprovalDeadline(start), start)).toBe(AUTO_APPROVAL_SECONDS);
    expect(secondsUntil("2027-03-20T10:00:40.000Z", start + 41_000)).toBe(0);
  });
});
