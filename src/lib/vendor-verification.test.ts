import { describe, it, expect } from "vitest";
import { isKnownSocialHost, normalizeSocialLink, validateSocialLinks, AUTO_APPROVAL_SECONDS, autoApprovalDeadline, secondsUntil, detectSocialBrand } from "./vendor-verification";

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

describe("brand detection", () => {
  it("labels Eloity, Instagram, TikTok, Facebook, X and YouTube links", () => {
    expect(detectSocialBrand("https://eloity.com/asoandco").brand).toBe("Eloity");
    expect(detectSocialBrand("https://www.eloity.com/store/aso").key).toBe("eloity");
    expect(detectSocialBrand("instagram.com/asoandco").key).toBe("instagram");
    expect(detectSocialBrand("https://tiktok.com/@aso").key).toBe("tiktok");
    expect(detectSocialBrand("https://facebook.com/aso").key).toBe("facebook");
    expect(detectSocialBrand("https://x.com/aso").key).toBe("x");
    expect(detectSocialBrand("https://youtube.com/@aso").key).toBe("youtube");
  });

  it("falls back to a plain website pill for other domains and look-alikes", () => {
    expect(detectSocialBrand("https://asoandco.ng").key).toBe("website");
    expect(detectSocialBrand("https://noteloity.com/store").key).toBe("website");
    expect(detectSocialBrand("").key).toBe("website");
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
