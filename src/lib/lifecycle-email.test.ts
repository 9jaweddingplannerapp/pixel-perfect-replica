import { describe, expect, it } from "vitest";
import {
  isLifecycleKind,
  lifecycleEmail,
  lifecycleRecipients,
  lifecyclePreview,
  shouldAlertChat,
} from "./lifecycle-email";

const base = {
  bookingId: "b1",
  coupleNames: "Tunde & Simi",
  service: "Catering",
  vendorName: "Zircon Catering",
  actorName: "Simi",
  link: "https://9jaweddingplanner.com/plans/p1/bookings",
};

describe("lifecycleRecipients", () => {
  it("never returns the actor", () => {
    const rows = [
      { user_id: "a", email: "a@example.com", full_name: "A", side: "couple" },
      { user_id: "b", email: "b@example.com", full_name: "B", side: "vendor" },
    ];
    expect(lifecycleRecipients(rows, "a").map((r) => r.user_id)).toEqual(["b"]);
  });

  it("drops contacts without a usable address", () => {
    const rows = [
      { user_id: "b", email: "", full_name: "B", side: "vendor" },
      { user_id: "c", email: "not-an-email", full_name: "C", side: "couple" },
    ];
    expect(lifecycleRecipients(rows, "a")).toEqual([]);
  });
});

describe("shouldAlertChat", () => {
  it("emails the first message they have not read", () => {
    expect(shouldAlertChat(1)).toBe(true);
  });

  it("stays quiet while an earlier message is still unread", () => {
    expect(shouldAlertChat(2)).toBe(false);
    expect(shouldAlertChat(7)).toBe(false);
  });
});

describe("isLifecycleKind", () => {
  it("accepts only the four shipped kinds", () => {
    expect(isLifecycleKind("booking")).toBe(true);
    expect(isLifecycleKind("message")).toBe(true);
    expect(isLifecycleKind("marketing")).toBe(false);
  });
});

describe("lifecycleEmail", () => {
  it("names the service and the couple in the subject", () => {
    const mail = lifecycleEmail({ ...base, kind: "booking" });
    expect(mail.subject).toContain("Catering");
    expect(mail.subject).toContain("Tunde & Simi");
  });

  it("quotes a chat message and escapes its markup", () => {
    const mail = lifecycleEmail({ ...base, kind: "message", detail: "Can we move it? <script>x</script>" });
    expect(mail.body).toContain("Can we move it?");
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
  });

  it("always carries the in-app link and the no-escrow line", () => {
    const mail = lifecycleEmail({ ...base, kind: "appointment" });
    expect(mail.html).toContain("https://9jaweddingplanner.com/plans/p1/bookings");
    expect(mail.body).toContain("never holds");
  });

  it("truncates a long note instead of pasting the whole thread", () => {
    const mail = lifecycleEmail({ ...base, kind: "message", detail: "x".repeat(900) });
    expect(mail.body).toContain("…");
    expect(mail.body.length).toBeLessThan(900);
  });

  it("previews only the first line", () => {
    expect(lifecyclePreview("Hello there\nSecond line")).toBe("Hello there");
  });
});
