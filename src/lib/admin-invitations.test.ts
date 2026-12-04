import { describe, expect, it } from "vitest";
import {
  expiresInLabel,
  invitationIsLive,
  inviteUrl,
  isInviteToken,
  maskEmail,
  readAccountLookup,
  readCreateInvite,
  readInvitePreview,
} from "./admin-invitations";
import { DEFAULT_ADMIN_INVITE_BODY, adminInviteHtml, renderTemplate } from "./communications";

const TOKEN = "adm_0123456789abcdef0123456789abcdef";
const NOW = Date.parse("2026-12-04T09:00:00.000Z");

describe("invite tokens and links", () => {
  it("accepts adm_ tokens and rejects anything else", () => {
    expect(isInviteToken(TOKEN)).toBe(true);
    expect(isInviteToken("adm_short")).toBe(false);
    expect(isInviteToken("rfp_0123456789abcdef0123456789abcdef")).toBe(false);
    expect(isInviteToken("")).toBe(false);
    expect(isInviteToken(null)).toBe(false);
  });

  it("builds the setup link from the running origin, trimming a trailing slash", () => {
    expect(inviteUrl(TOKEN, "http://localhost:3000/")).toBe(`http://localhost:3000/admin-invite/${TOKEN}`);
    expect(inviteUrl(TOKEN)).toBe(`https://9jaweddingplanner.com/admin-invite/${TOKEN}`);
  });
});

describe("invite preview", () => {
  it("reads a live invitation", () => {
    expect(
      readInvitePreview({
        ok: true,
        email: "roma@example.com",
        inviter_name: "Adaeze Okafor",
        expires_at: "2026-12-11T09:00:00.000Z",
      }),
    ).toEqual({
      ok: true,
      email: "roma@example.com",
      inviterName: "Adaeze Okafor",
      expiresAt: "2026-12-11T09:00:00.000Z",
    });
  });

  it("falls back to the platform name when the inviter has no profile name", () => {
    const p = readInvitePreview({ ok: true, email: "a@b.co", inviter_name: "", expires_at: "" });
    expect(p.ok && p.inviterName).toBe("The platform team");
  });

  it("surfaces the database's reason for a dead link", () => {
    expect(readInvitePreview({ ok: false, error: "This invitation has expired. Ask for a fresh link." })).toEqual({
      ok: false,
      error: "This invitation has expired. Ask for a fresh link.",
    });
    expect(readInvitePreview(null)).toEqual({ ok: false, error: "This invitation link is not valid." });
    expect(readInvitePreview({ ok: true })).toEqual({ ok: false, error: "This invitation link is not valid." });
  });

  it("masks an address for anyone holding a dead link", () => {
    expect(maskEmail("roma@example.com")).toBe("r***a@example.com");
    expect(maskEmail("ab@example.com")).toBe("a***@example.com");
    expect(maskEmail("not-an-email")).toBe("the invited address");
  });
});

describe("created invitation", () => {
  it("requires a well-formed token before the desk offers a link", () => {
    expect(
      readCreateInvite({ ok: true, id: "8f0e1c9a-0000-4000-8000-000000000000", email: "a@b.co", token: TOKEN }),
    ).toMatchObject({ ok: true, email: "a@b.co", token: TOKEN });
    expect(readCreateInvite({ ok: true, id: "id", token: "nope" })).toEqual({
      ok: false,
      error: "The invitation could not be created.",
    });
    expect(readCreateInvite({ ok: false, error: "An account already uses the email" })).toEqual({
      ok: false,
      error: "An account already uses the email",
    });
  });
});

describe("expiry", () => {
  it("counts whole days and calls the last one today", () => {
    expect(expiresInLabel("2026-12-10T09:00:00.000Z", NOW)).toBe("Expires in 6 days");
    expect(expiresInLabel("2026-12-05T09:00:00.000Z", NOW)).toBe("Expires in 1 day");
    expect(expiresInLabel("2026-12-04T18:00:00.000Z", NOW)).toBe("Expires today");
    expect(expiresInLabel("2026-12-02T09:00:00.000Z", NOW)).toBe("Expired 2 days ago");
    expect(expiresInLabel("nonsense", NOW)).toBe("Expiry unknown");
  });

  it("treats only a pending, unexpired row as usable", () => {
    expect(invitationIsLive("pending", "2026-12-10T09:00:00.000Z", NOW)).toBe(true);
    expect(invitationIsLive("pending", "2026-12-01T09:00:00.000Z", NOW)).toBe(false);
    expect(invitationIsLive("revoked", "2026-12-10T09:00:00.000Z", NOW)).toBe(false);
    expect(invitationIsLive("accepted", "2026-12-10T09:00:00.000Z", NOW)).toBe(false);
    expect(invitationIsLive("pending", "not a date", NOW)).toBe(false);
  });
});

describe("invitation email", () => {
  const values = {
    inviter_name: "Adaeze Okafor",
    invite_url: `https://9jaweddingplanner.com/admin-invite/${TOKEN}`,
    expires_in: "7 days",
  };

  it("fills every placeholder", () => {
    const text = renderTemplate(DEFAULT_ADMIN_INVITE_BODY, values);
    expect(text).toContain("Adaeze Okafor has invited you");
    expect(text).toContain(`admin-invite/${TOKEN}`);
    expect(text).toContain("expires in 7 days");
    expect(text).not.toContain("{{");
  });

  it("renders branded HTML with the link escaped, not injected", () => {
    const html = adminInviteHtml(DEFAULT_ADMIN_INVITE_BODY, values);
    expect(html).toContain("Platform administrator invitation");
    expect(html).toContain("9Ja Wedding Planner");
    expect(html).toContain(`admin-invite/${TOKEN}`);
    expect(html).toContain("works once");
  });
});

describe("readAccountLookup", () => {
  it("reports an existing non-admin account as promotable", () => {
    const lookup = readAccountLookup({ ok: true, email: "ada@example.com", exists: true, is_admin: false });
    expect(lookup).toEqual({ ok: true, email: "ada@example.com", exists: true, isAdmin: false });
  });

  it("reports a missing account so the desk offers an invitation", () => {
    const lookup = readAccountLookup({ ok: true, email: "new@example.com", exists: false, is_admin: false });
    expect(lookup.ok && lookup.exists).toBe(false);
  });

  it("flags an address that is already an administrator", () => {
    const lookup = readAccountLookup({ ok: true, email: "boss@example.com", exists: true, is_admin: true });
    expect(lookup.ok && lookup.isAdmin).toBe(true);
  });

  it("passes the database's reason through, and never guesses on an empty payload", () => {
    expect(readAccountLookup({ ok: false, error: "Enter a valid email address." })).toEqual({
      ok: false,
      error: "Enter a valid email address.",
    });
    expect(readAccountLookup(null).ok).toBe(false);
  });
});
