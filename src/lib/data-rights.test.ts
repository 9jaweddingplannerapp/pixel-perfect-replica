import { describe, expect, it } from "vitest";
import { DELETE_PHRASE, confirmsDeletion, exportFileName, readableBytes } from "./data-rights";

describe("confirmsDeletion", () => {
  it("accepts the typed word in any case, with spaces", () => {
    expect(confirmsDeletion(DELETE_PHRASE)).toBe(true);
    expect(confirmsDeletion("  delete ")).toBe(true);
  });

  it("refuses anything else", () => {
    expect(confirmsDeletion("")).toBe(false);
    expect(confirmsDeletion("yes")).toBe(false);
    expect(confirmsDeletion("DELETE MY ACCOUNT")).toBe(false);
  });
});

describe("exportFileName", () => {
  it("names the file after the account and the day", () => {
    expect(exportFileName(new Date("2026-12-12T10:00:00Z"), "ada.obi@example.com")).toBe(
      "9ja-account-ada.obi-2026-12-12.json",
    );
  });

  it("works without an email and strips unsafe characters", () => {
    expect(exportFileName(new Date("2026-01-02T00:00:00Z"))).toBe("9ja-account-2026-01-02.json");
    expect(exportFileName(new Date("2026-01-02T00:00:00Z"), "a b/c@example.com")).toBe(
      "9ja-account-a-b-c-2026-01-02.json",
    );
  });
});

describe("readableBytes", () => {
  it("prints a human size", () => {
    expect(readableBytes(0)).toBe("0 KB");
    expect(readableBytes(2048)).toBe("2 KB");
    expect(readableBytes(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});
