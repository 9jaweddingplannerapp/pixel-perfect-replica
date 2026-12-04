import { describe, expect, it } from "vitest";
import {
  getPlatformSocials,
  normaliseSocialUrl,
  socialEnabledKey,
  socialSettingKey,
} from "./contact";

describe("normaliseSocialUrl", () => {
  it("accepts full URLs and bare domains, normalising the scheme", () => {
    expect(normaliseSocialUrl("https://eloity.com/9jaweddingplanner")).toBe("https://eloity.com/9jaweddingplanner");
    expect(normaliseSocialUrl("instagram.com/9ja")).toBe("https://instagram.com/9ja");
    expect(normaliseSocialUrl("  https://x.com/9ja  ")).toBe("https://x.com/9ja");
  });

  it("rejects blanks, non-http schemes and nonsense", () => {
    expect(normaliseSocialUrl("")).toBeNull();
    expect(normaliseSocialUrl(undefined)).toBeNull();
    expect(normaliseSocialUrl("javascript:alert(1)")).toBeNull();
    expect(normaliseSocialUrl("not a url")).toBeNull();
  });
});

describe("getPlatformSocials", () => {
  const values = (entries: Record<string, unknown>) => entries;

  it("returns the saved channels in brand order, skipping blank URLs", () => {
    const socials = getPlatformSocials(
      values({
        [socialSettingKey("eloity")]: "https://eloity.com/9jaweddingplanner",
        [socialSettingKey("instagram")]: "https://instagram.com/9jaweddingplanner",
        [socialSettingKey("facebook")]: "",
      }),
    );
    expect(socials.map((s) => s.network)).toEqual(["eloity", "instagram"]);
    expect(socials[0].url).toBe("https://eloity.com/9jaweddingplanner");
  });

  it("omits a channel that is switched off even when it has a URL", () => {
    const socials = getPlatformSocials(
      values({
        [socialSettingKey("Instagram")]: "",
        [socialSettingKey("instagram")]: "https://instagram.com/9jaweddingplanner",
        [socialEnabledKey("instagram")]: false,
      }),
    );
    expect(socials).toEqual([]);
  });

  it("falls back only while the settings are still loading", () => {
    expect(getPlatformSocials(undefined).map((s) => s.network)).toEqual([
      "eloity",
      "instagram",
      "tiktok",
      "facebook",
    ]);
    expect(getPlatformSocials({})).toEqual([]);
  });

  it("treats a blank saved URL as a deliberate opt-out", () => {
    const socials = getPlatformSocials(values({ [socialSettingKey("eloity")]: "   " }));
    expect(socials.some((s) => s.network === "eloity")).toBe(false);
  });
});
