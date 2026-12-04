import { describe, expect, it } from "vitest";
import {
  DEFAULT_EMAIL_BODY,
  DEFAULT_EMAIL_CAP,
  DEFAULT_EMAIL_SUBJECT,
  DEFAULT_SMS_TEMPLATE,
  emailHtml,
  escapeHtml,
  previewValues,
  readCap,
  readEmailTemplate,
  readSmsTemplate,
  renderTemplate,
  smsSegments,
} from "./communications";

const values = { couple_names: "Tunde & Simi", category: "Catering", budget: "₦1,500,000" };

describe("renderTemplate", () => {
  it("replaces known placeholders and leaves unknown ones visible", () => {
    expect(renderTemplate("{{couple_names}} needs {{category}} ({{typo}})", values)).toBe(
      "Tunde & Simi needs Catering ({{typo}})",
    );
  });

  it("tolerates spaces inside the braces", () => {
    expect(renderTemplate("Hi {{ couple_names }}", values)).toBe("Hi Tunde & Simi");
  });

  it("never substitutes inherited object properties", () => {
    expect(renderTemplate("{{constructor}}", {})).toBe("{{constructor}}");
  });
});

describe("template readers", () => {
  it("reads the stored subject/body object", () => {
    expect(readEmailTemplate({ subject: "A", body: "B" })).toEqual({ subject: "A", body: "B" });
  });

  it("falls back per field and for junk values", () => {
    expect(readEmailTemplate({ subject: "", body: "B" }).subject).toBe(DEFAULT_EMAIL_SUBJECT);
    expect(readEmailTemplate(null)).toEqual({ subject: DEFAULT_EMAIL_SUBJECT, body: DEFAULT_EMAIL_BODY });
    expect(readSmsTemplate(42)).toBe(DEFAULT_SMS_TEMPLATE);
  });

  it("accepts a bare string as the email body", () => {
    expect(readEmailTemplate("Hello").body).toBe("Hello");
  });
});

describe("readCap", () => {
  it("accepts JSON numbers and numeric strings within bounds", () => {
    expect(readCap(5, DEFAULT_EMAIL_CAP)).toBe(5);
    expect(readCap("12", 5)).toBe(12);
  });

  it("falls back for negatives, junk and clamps to 100", () => {
    expect(readCap(-1, 5)).toBe(5);
    expect(readCap("lots", 5)).toBe(5);
    expect(readCap(500, 5)).toBe(100);
  });
});

describe("emailHtml", () => {
  it("escapes user-supplied values and renders paragraphs", () => {
    const html = emailHtml("Hello {{vendor_name}}\n\nSecond <b>block</b>", { vendor_name: "<script>" });
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;b&gt;block&lt;/b&gt;");
  });

  it("escapes ampersands", () => {
    expect(escapeHtml("Tunde & Simi")).toBe("Tunde &amp; Simi");
  });
});

describe("preview and segments", () => {
  it("previews every placeholder with sample data", () => {
    const sample = previewValues();
    const rendered = renderTemplate(DEFAULT_SMS_TEMPLATE, sample);
    expect(rendered).not.toContain("{{");
    expect(rendered).toContain("Tunde & Simi");
  });

  it("counts 160-character segments, at least one", () => {
    expect(smsSegments("short")).toBe(1);
    expect(smsSegments("x".repeat(161))).toBe(2);
  });
});
