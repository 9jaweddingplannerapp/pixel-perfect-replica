import { describe, expect, it } from "vitest";
import { checkVerdict, checkableLinks, isCheckableLink, reachableStatus, summariseChecks } from "./social-check";

describe("isCheckableLink", () => {
  it("accepts http and https", () => {
    expect(isCheckableLink("https://instagram.com/ada")).toBe(true);
    expect(isCheckableLink("instagram.com/ada")).toBe(true);
  });

  it("refuses rubbish", () => {
    expect(isCheckableLink("")).toBe(false);
    expect(isCheckableLink("javascript:alert(1)")).toBe(false);
  });
});

describe("checkableLinks", () => {
  it("normalises, dedupes and caps the list", () => {
    const links = checkableLinks(["instagram.com/ada", "https://instagram.com/ada", "https://example.com/x"]);
    expect(links).toEqual(["https://instagram.com/ada", "https://example.com/x"]);
  });

  it("handles empty input", () => {
    expect(checkableLinks(null)).toEqual([]);
  });
});

describe("reachableStatus", () => {
  it("counts a reply as reachable, even a private one", () => {
    expect(reachableStatus(200)).toBe(true);
    expect(reachableStatus(301)).toBe(true);
    expect(reachableStatus(403)).toBe(true);
    expect(reachableStatus(429)).toBe(true);
  });

  it("counts an error or no answer as unreachable", () => {
    expect(reachableStatus(404)).toBe(false);
    expect(reachableStatus(500)).toBe(false);
    expect(reachableStatus(null)).toBe(false);
  });
});

describe("summariseChecks", () => {
  it("lists what failed and says so in words", () => {
    const summary = summariseChecks([
      { url: "https://instagram.com/a", reachable: true, status: 200 },
      { url: "https://example.com/gone", reachable: false, status: 404 },
    ]);
    expect(summary).toEqual({ checked: 2, reachable: 1, failing: ["https://example.com/gone"] });
    expect(checkVerdict(summary)).toBe("1 of 2 links did not answer. Fix or remove them.");
  });

  it("handles nothing checked", () => {
    expect(checkVerdict(summariseChecks([]))).toContain("No links checked yet");
  });
});
